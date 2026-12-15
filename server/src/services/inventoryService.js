const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const {
  NotFoundError,
  BadRequestError,
  InsufficientStockError,
} = require('../utils/errors');
const { parsePagination, buildPaginationMeta, escapeRegex } = require('../utils/pagination');

async function listInventory(query) {
  const { page, limit, skip, sortBy, sortOrder } = parsePagination(query, {
    defaultLimit: 10,
    allowedSortFields: ['quantity', 'reserved', 'available', 'productName', 'sku', 'warehouseCode', 'updatedAt'],
    defaultSortBy: 'updatedAt',
    defaultSortOrder: 'desc',
  });

  const matchStage = {};
  if (query.warehouseId) {
    matchStage.warehouse = new mongoose.Types.ObjectId(query.warehouseId);
  }
  if (query.productId) {
    matchStage.product = new mongoose.Types.ObjectId(query.productId);
  }

  const pipeline = [
    { $match: matchStage },
    {
      $lookup: {
        from: 'products',
        localField: 'product',
        foreignField: '_id',
        as: 'productDoc',
      },
    },
    { $unwind: '$productDoc' },
    {
      $lookup: {
        from: 'warehouses',
        localField: 'warehouse',
        foreignField: '_id',
        as: 'warehouseDoc',
      },
    },
    { $unwind: '$warehouseDoc' },
    {
      $addFields: {
        available: { $max: [0, { $subtract: ['$quantity', '$reserved'] }] },
        effectiveReorderPoint: { $ifNull: ['$reorderPoint', '$productDoc.reorderPoint'] },
        productName: '$productDoc.name',
        sku: '$productDoc.sku',
        warehouseCode: '$warehouseDoc.code',
      },
    },
    {
      $addFields: {
        isLowStock: { $lte: ['$available', '$effectiveReorderPoint'] },
      },
    },
  ];

  const postFilters = {};
  if (query.category) {
    postFilters['productDoc.category'] = query.category;
  }
  if (query.lowStockOnly === 'true') {
    postFilters.isLowStock = true;
  }
  if (query.outOfStockOnly === 'true') {
    postFilters.available = { $lte: 0 };
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    postFilters.$or = [
      { 'productDoc.name': regex },
      { 'productDoc.sku': regex },
      { 'productDoc.category': regex },
      { 'warehouseDoc.name': regex },
      { 'warehouseDoc.code': regex },
    ];
  }

  if (Object.keys(postFilters).length > 0) {
    pipeline.push({ $match: postFilters });
  }

  const [result] = await Inventory.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [
          { $sort: { [sortBy]: sortOrder, _id: 1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 1,
              quantity: 1,
              reserved: 1,
              available: 1,
              reorderPoint: 1,
              effectiveReorderPoint: 1,
              isLowStock: 1,
              lastRestockedAt: 1,
              updatedAt: 1,
              product: {
                _id: '$productDoc._id',
                sku: '$productDoc.sku',
                name: '$productDoc.name',
                category: '$productDoc.category',
                unit: '$productDoc.unit',
                unitPrice: '$productDoc.unitPrice',
                reorderPoint: '$productDoc.reorderPoint',
                isActive: '$productDoc.isActive',
              },
              warehouse: {
                _id: '$warehouseDoc._id',
                code: '$warehouseDoc.code',
                name: '$warehouseDoc.name',
                city: '$warehouseDoc.city',
                isActive: '$warehouseDoc.isActive',
              },
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const total = result?.totalCount?.[0]?.count || 0;
  return {
    items: result?.items || [],
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function listMovements(query) {
  const { page, limit, skip, sort } = parsePagination(query, {
    defaultLimit: 15,
    allowedSortFields: ['createdAt', 'type', 'quantityDelta'],
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });

  const filter = {};
  if (query.warehouseId) filter.warehouse = query.warehouseId;
  if (query.productId) filter.product = query.productId;
  if (query.orderId) filter.order = query.orderId;
  if (query.type) filter.type = query.type;
  if (query.search) {
    filter.reason = new RegExp(escapeRegex(query.search), 'i');
  }

  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('product', 'sku name')
      .populate('warehouse', 'code name')
      .populate('relatedWarehouse', 'code name')
      .populate('order', 'orderNumber')
      .populate('performedBy', 'name email role')
      .lean(),
    StockMovement.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function adjustStock({
  productId,
  warehouseId,
  quantityDelta,
  type,
  reorderPoint,
  reason,
  userId,
}) {
  const [product, warehouse] = await Promise.all([
    Product.findById(productId),
    Warehouse.findById(warehouseId),
  ]);

  if (!product) throw new NotFoundError('Product');
  if (!warehouse) throw new NotFoundError('Warehouse');

  if (quantityDelta > 0) {
    if (!product.isActive) {
      throw new BadRequestError('Cannot restock an inactive product');
    }
    if (!warehouse.isActive) {
      throw new BadRequestError('Cannot restock an inactive warehouse');
    }

    const setFields = { lastRestockedAt: new Date() };
    if (reorderPoint !== undefined) {
      setFields.reorderPoint = reorderPoint;
    }

    const prevDoc = await Inventory.findOneAndUpdate(
      { product: productId, warehouse: warehouseId },
      {
        $inc: { quantity: quantityDelta },
        $set: setFields,
        $setOnInsert: { product: productId, warehouse: warehouseId, reserved: 0 },
      },
      { upsert: true, new: false }
    );

    const previousQuantity = prevDoc ? prevDoc.quantity : 0;
    const previousReserved = prevDoc ? prevDoc.reserved : 0;
    const newQuantity = previousQuantity + quantityDelta;

    const updated = await Inventory.findOne({ product: productId, warehouse: warehouseId })
      .populate('product', 'sku name category unit unitPrice reorderPoint')
      .populate('warehouse', 'code name city');

    const movement = await StockMovement.create({
      product: productId,
      warehouse: warehouseId,
      type: type || 'RESTOCK',
      quantityDelta,
      reservedDelta: 0,
      previousQuantity,
      newQuantity,
      previousReserved,
      newReserved: previousReserved,
      reason: reason || 'Manual stock addition',
      performedBy: userId,
    });

    return { inventory: updated, movement };
  }

  // Negative adjustment: must respect reserved stock atomically
  const absDelta = Math.abs(quantityDelta);
  const updateOps = { $inc: { quantity: quantityDelta } };
  if (reorderPoint !== undefined) {
    updateOps.$set = { reorderPoint };
  }

  const prevDoc = await Inventory.findOneAndUpdate(
    {
      product: productId,
      warehouse: warehouseId,
      $expr: { $gte: [{ $subtract: ['$quantity', '$reserved'] }, absDelta] },
    },
    updateOps,
    { new: false }
  );

  if (!prevDoc) {
    const existing = await Inventory.findOne({ product: productId, warehouse: warehouseId });
    if (!existing) {
      throw new BadRequestError('No inventory record exists for this product in the selected warehouse');
    }
    const available = Math.max(0, existing.quantity - existing.reserved);
    throw new InsufficientStockError(
      `Cannot reduce stock by ${absDelta}. Only ${available} unreserved units are available (${existing.reserved} reserved)`,
      { available, reserved: existing.reserved, requestedReduction: absDelta }
    );
  }

  const previousQuantity = prevDoc.quantity;
  const newQuantity = previousQuantity + quantityDelta;

  const updated = await Inventory.findById(prevDoc._id)
    .populate('product', 'sku name category unit unitPrice reorderPoint')
    .populate('warehouse', 'code name city');

  const movement = await StockMovement.create({
    product: productId,
    warehouse: warehouseId,
    type: type || 'ADJUSTMENT',
    quantityDelta,
    reservedDelta: 0,
    previousQuantity,
    newQuantity,
    previousReserved: prevDoc.reserved,
    newReserved: prevDoc.reserved,
    reason: reason || 'Manual stock reduction',
    performedBy: userId,
  });

  return { inventory: updated, movement };
}

async function transferStock({
  productId,
  fromWarehouseId,
  toWarehouseId,
  quantity,
  reason,
  userId,
}) {
  if (String(fromWarehouseId) === String(toWarehouseId)) {
    throw new BadRequestError('Source and destination warehouses must be different');
  }

  const [product, fromWarehouse, toWarehouse] = await Promise.all([
    Product.findById(productId),
    Warehouse.findById(fromWarehouseId),
    Warehouse.findById(toWarehouseId),
  ]);

  if (!product) throw new NotFoundError('Product');
  if (!fromWarehouse) throw new NotFoundError('Source warehouse');
  if (!toWarehouse) throw new NotFoundError('Destination warehouse');
  if (!toWarehouse.isActive) {
    throw new BadRequestError('Cannot transfer stock into an inactive warehouse');
  }

  // Step 1: Atomically deduct available stock from source warehouse
  const prevSource = await Inventory.findOneAndUpdate(
    {
      product: productId,
      warehouse: fromWarehouseId,
      $expr: { $gte: [{ $subtract: ['$quantity', '$reserved'] }, quantity] },
    },
    { $inc: { quantity: -quantity } },
    { new: false }
  );

  if (!prevSource) {
    const existing = await Inventory.findOne({ product: productId, warehouse: fromWarehouseId });
    const available = existing ? Math.max(0, existing.quantity - existing.reserved) : 0;
    throw new InsufficientStockError(
      `Insufficient available stock in ${fromWarehouse.code} for ${product.sku}. Available: ${available}, requested: ${quantity}`,
      { available, requested: quantity, warehouseCode: fromWarehouse.code, sku: product.sku }
    );
  }

  // Step 2: Atomically credit destination warehouse (with compensating rollback if Step 2 fails)
  let prevDest;
  try {
    prevDest = await Inventory.findOneAndUpdate(
      { product: productId, warehouse: toWarehouseId },
      {
        $inc: { quantity },
        $set: { lastRestockedAt: new Date() },
        $setOnInsert: { product: productId, warehouse: toWarehouseId, reserved: 0 },
      },
      { upsert: true, new: false }
    );
  } catch (err) {
    await Inventory.findOneAndUpdate(
      { product: productId, warehouse: fromWarehouseId },
      { $inc: { quantity } }
    );
    throw err;
  }

  const destPrevQty = prevDest ? prevDest.quantity : 0;
  const destPrevReserved = prevDest ? prevDest.reserved : 0;

  const transferReason = reason || `Stock transfer ${fromWarehouse.code} -> ${toWarehouse.code}`;

  const [sourceInventory, destinationInventory, movements] = await Promise.all([
    Inventory.findOne({ product: productId, warehouse: fromWarehouseId })
      .populate('product', 'sku name')
      .populate('warehouse', 'code name'),
    Inventory.findOne({ product: productId, warehouse: toWarehouseId })
      .populate('product', 'sku name')
      .populate('warehouse', 'code name'),
    StockMovement.insertMany([
      {
        product: productId,
        warehouse: fromWarehouseId,
        relatedWarehouse: toWarehouseId,
        type: 'TRANSFER_OUT',
        quantityDelta: -quantity,
        reservedDelta: 0,
        previousQuantity: prevSource.quantity,
        newQuantity: prevSource.quantity - quantity,
        previousReserved: prevSource.reserved,
        newReserved: prevSource.reserved,
        reason: transferReason,
        performedBy: userId,
      },
      {
        product: productId,
        warehouse: toWarehouseId,
        relatedWarehouse: fromWarehouseId,
        type: 'TRANSFER_IN',
        quantityDelta: quantity,
        reservedDelta: 0,
        previousQuantity: destPrevQty,
        newQuantity: destPrevQty + quantity,
        previousReserved: destPrevReserved,
        newReserved: destPrevReserved,
        reason: transferReason,
        performedBy: userId,
      },
    ]),
  ]);

  return {
    sourceInventory,
    destinationInventory,
    movements,
  };
}

/**
 * Atomically reserves inventory for each item in an order.
 * Rolls back all prior item reservations if any item has insufficient available stock.
 */
async function reserveItemsAtomic(items, orderId, userId, orderNumber) {
  const reservedRecords = [];

  try {
    for (const item of items) {
      const prevInv = await Inventory.findOneAndUpdate(
        {
          product: item.product,
          warehouse: item.warehouse,
          $expr: { $gte: [{ $subtract: ['$quantity', '$reserved'] }, item.quantity] },
        },
        { $inc: { reserved: item.quantity } },
        { new: false }
      );

      if (!prevInv) {
        const current = await Inventory.findOne({
          product: item.product,
          warehouse: item.warehouse,
        });
        const available = current ? Math.max(0, current.quantity - current.reserved) : 0;
        throw new InsufficientStockError(
          `Insufficient available stock for ${item.sku} in warehouse ${item.warehouseCode}. Available: ${available}, requested: ${item.quantity}`,
          {
            productId: String(item.product),
            sku: item.sku,
            warehouseId: String(item.warehouse),
            warehouseCode: item.warehouseCode,
            available,
            requested: item.quantity,
          }
        );
      }

      reservedRecords.push({ item, prevInv });
    }
  } catch (err) {
    // Compensating rollback for any items already reserved in this order
    for (const record of reservedRecords) {
      await Inventory.findOneAndUpdate(
        {
          product: record.item.product,
          warehouse: record.item.warehouse,
          reserved: { $gte: record.item.quantity },
        },
        { $inc: { reserved: -record.item.quantity } }
      );
    }
    throw err;
  }

  if (reservedRecords.length > 0) {
    await StockMovement.insertMany(
      reservedRecords.map(({ item, prevInv }) => ({
        product: item.product,
        warehouse: item.warehouse,
        order: orderId,
        type: 'RESERVE',
        quantityDelta: 0,
        reservedDelta: item.quantity,
        previousQuantity: prevInv.quantity,
        newQuantity: prevInv.quantity,
        previousReserved: prevInv.reserved,
        newReserved: prevInv.reserved + item.quantity,
        reason: `Reserved for order ${orderNumber}`,
        performedBy: userId,
      }))
    );
  }
}

async function releaseReservedItemsAtomic(items, orderId, userId, reason) {
  const movements = [];

  for (const item of items) {
    const prevInv = await Inventory.findOneAndUpdate(
      {
        product: item.product,
        warehouse: item.warehouse,
        reserved: { $gte: item.quantity },
      },
      { $inc: { reserved: -item.quantity } },
      { new: false }
    );

    if (prevInv) {
      movements.push({
        product: item.product,
        warehouse: item.warehouse,
        order: orderId,
        type: 'RELEASE',
        quantityDelta: 0,
        reservedDelta: -item.quantity,
        previousQuantity: prevInv.quantity,
        newQuantity: prevInv.quantity,
        previousReserved: prevInv.reserved,
        newReserved: prevInv.reserved - item.quantity,
        reason,
        performedBy: userId,
      });
    }
  }

  if (movements.length > 0) {
    await StockMovement.insertMany(movements);
  }
}

async function fulfillReservedItemsAtomic(items, orderId, userId, reason) {
  const fulfilledRecords = [];

  try {
    for (const item of items) {
      const prevInv = await Inventory.findOneAndUpdate(
        {
          product: item.product,
          warehouse: item.warehouse,
          quantity: { $gte: item.quantity },
          reserved: { $gte: item.quantity },
        },
        { $inc: { quantity: -item.quantity, reserved: -item.quantity } },
        { new: false }
      );

      if (!prevInv) {
        throw new InsufficientStockError(
          `Cannot fulfill order item ${item.sku} from ${item.warehouseCode}: reserved or on-hand stock mismatch`
        );
      }

      fulfilledRecords.push({ item, prevInv });
    }
  } catch (err) {
    for (const record of fulfilledRecords) {
      await Inventory.findOneAndUpdate(
        { product: record.item.product, warehouse: record.item.warehouse },
        { $inc: { quantity: record.item.quantity, reserved: record.item.quantity } }
      );
    }
    throw err;
  }

  if (fulfilledRecords.length > 0) {
    await StockMovement.insertMany(
      fulfilledRecords.map(({ item, prevInv }) => ({
        product: item.product,
        warehouse: item.warehouse,
        order: orderId,
        type: 'FULFILL',
        quantityDelta: -item.quantity,
        reservedDelta: -item.quantity,
        previousQuantity: prevInv.quantity,
        newQuantity: prevInv.quantity - item.quantity,
        previousReserved: prevInv.reserved,
        newReserved: prevInv.reserved - item.quantity,
        reason,
        performedBy: userId,
      }))
    );
  }
}

module.exports = {
  listInventory,
  listMovements,
  adjustStock,
  transferStock,
  reserveItemsAtomic,
  releaseReservedItemsAtomic,
  fulfillReservedItemsAtomic,
};
