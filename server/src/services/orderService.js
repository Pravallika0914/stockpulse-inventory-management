const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const inventoryService = require('./inventoryService');
const {
  BadRequestError,
  ConflictError,
  NotFoundError,
} = require('../utils/errors');
const { parsePagination, buildPaginationMeta, escapeRegex } = require('../utils/pagination');

const ALLOWED_TRANSITIONS = {
  PENDING: ['CONFIRMED', 'PROCESSING', 'SHIPPED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const CANCELLABLE_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING'];

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

async function listOrders(query) {
  const { page, limit, skip, sort } = parsePagination(query, {
    defaultLimit: 10,
    allowedSortFields: ['createdAt', 'totalAmount', 'status', 'orderNumber', 'customerName'],
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });

  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.warehouseId) {
    filter['items.warehouse'] = new mongoose.Types.ObjectId(query.warehouseId);
  }
  if (query.dateFrom || query.dateTo) {
    filter.createdAt = {};
    if (query.dateFrom) filter.createdAt.$gte = new Date(query.dateFrom);
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      if (query.dateTo.length === 10) {
        end.setUTCHours(23, 59, 59, 999);
      }
      filter.createdAt.$lte = end;
    }
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { orderNumber: regex },
      { customerName: regex },
      { customerEmail: regex },
    ];
  }

  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('createdBy', 'name email role')
      .lean(),
    Order.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function getOrderById(id) {
  const order = await Order.findById(id)
    .populate('createdBy', 'name email role')
    .populate('statusHistory.changedBy', 'name email role')
    .lean();

  if (!order) {
    throw new NotFoundError('Order');
  }

  return order;
}

async function createOrder(data, userId) {
  // Merge duplicate (productId, warehouseId) lines so reservation is deterministic
  const mergedMap = new Map();
  for (const rawItem of data.items) {
    const key = `${rawItem.productId}:${rawItem.warehouseId}`;
    const existing = mergedMap.get(key);
    if (existing) {
      existing.quantity += rawItem.quantity;
    } else {
      mergedMap.set(key, { ...rawItem });
    }
  }
  const mergedItems = Array.from(mergedMap.values());

  const productIds = [...new Set(mergedItems.map((i) => i.productId))];
  const warehouseIds = [...new Set(mergedItems.map((i) => i.warehouseId))];

  const [products, warehouses] = await Promise.all([
    Product.find({ _id: { $in: productIds } }).lean(),
    Warehouse.find({ _id: { $in: warehouseIds } }).lean(),
  ]);

  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const warehouseMap = new Map(warehouses.map((w) => [String(w._id), w]));

  const resolvedItems = mergedItems.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new NotFoundError(`Product (${item.productId})`);
    }
    if (!product.isActive) {
      throw new BadRequestError(`Product ${product.sku} is inactive and cannot be ordered`);
    }

    const warehouse = warehouseMap.get(item.warehouseId);
    if (!warehouse) {
      throw new NotFoundError(`Warehouse (${item.warehouseId})`);
    }
    if (!warehouse.isActive) {
      throw new BadRequestError(`Warehouse ${warehouse.code} is inactive and cannot fulfill orders`);
    }

    const lineTotal = Math.round(product.unitPrice * item.quantity * 100) / 100;
    return {
      product: product._id,
      warehouse: warehouse._id,
      sku: product.sku,
      productName: product.name,
      warehouseCode: warehouse.code,
      quantity: item.quantity,
      unitPrice: product.unitPrice,
      lineTotal,
    };
  });

  const totalAmount =
    Math.round(resolvedItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
  const orderId = new mongoose.Types.ObjectId();
  const orderNumber = generateOrderNumber();

  // Atomically reserve stock BEFORE persisting order; if reservation fails, no orphan order is created
  await inventoryService.reserveItemsAtomic(resolvedItems, orderId, userId, orderNumber);

  try {
    const order = await Order.create({
      _id: orderId,
      orderNumber,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      shippingAddress: data.shippingAddress,
      notes: data.notes || '',
      status: 'PENDING',
      items: resolvedItems,
      totalAmount,
      createdBy: userId,
      statusHistory: [
        {
          status: 'PENDING',
          note: 'Order created and stock reserved',
          changedBy: userId,
          changedAt: new Date(),
        },
      ],
    });

    return getOrderById(order._id);
  } catch (err) {
    // Roll back stock reservation if order persistence fails
    await inventoryService.releaseReservedItemsAtomic(
      resolvedItems,
      orderId,
      userId,
      `Rollback reservation after order creation failure (${orderNumber})`
    );
    throw err;
  }
}

async function updateOrderStatus(orderId, { status, note }, userId) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new NotFoundError('Order');
  }

  const allowed = ALLOWED_TRANSITIONS[existing.status] || [];
  if (!allowed.includes(status)) {
    throw new ConflictError(
      `Invalid status transition from '${existing.status}' to '${status}'`
    );
  }

  // Atomically claim the status transition to prevent concurrent double-fulfillment
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: existing.status },
    {
      $set: { status },
      $push: {
        statusHistory: {
          status,
          note: note || `Status updated to ${status}`,
          changedBy: userId,
          changedAt: new Date(),
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Order status was modified concurrently. Please refresh and retry');
  }

  if (status === 'SHIPPED') {
    try {
      await inventoryService.fulfillReservedItemsAtomic(
        updated.items,
        updated._id,
        userId,
        `Fulfilled order ${updated.orderNumber}`
      );
    } catch (err) {
      // Revert order status if fulfillment unexpectedly failed
      await Order.findByIdAndUpdate(orderId, {
        $set: { status: existing.status },
        $push: {
          statusHistory: {
            status: existing.status,
            note: `Reverted from ${status} due to stock fulfillment error`,
            changedBy: userId,
            changedAt: new Date(),
          },
        },
      });
      throw err;
    }
  }

  return getOrderById(orderId);
}

async function cancelOrder(orderId, { reason }, userId) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new NotFoundError('Order');
  }

  if (!CANCELLABLE_STATUSES.includes(existing.status)) {
    throw new ConflictError(`Cannot cancel order with status '${existing.status}'`);
  }

  // Atomically lock cancellation so concurrent cancel requests cannot double-release stock
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: { $in: CANCELLABLE_STATUSES } },
    {
      $set: { status: 'CANCELLED' },
      $push: {
        statusHistory: {
          status: 'CANCELLED',
          note: reason || 'Order cancelled',
          changedBy: userId,
          changedAt: new Date(),
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Order is no longer cancellable');
  }

  await inventoryService.releaseReservedItemsAtomic(
    updated.items,
    updated._id,
    userId,
    `Released reserved stock for cancelled order ${updated.orderNumber}: ${reason || 'Cancelled'}`
  );

  return getOrderById(orderId);
}

module.exports = {
  listOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  cancelOrder,
};
