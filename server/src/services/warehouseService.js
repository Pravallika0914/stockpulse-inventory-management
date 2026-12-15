const mongoose = require('mongoose');
const Warehouse = require('../models/Warehouse');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const { ConflictError, NotFoundError } = require('../utils/errors');
const { parsePagination, buildPaginationMeta, escapeRegex } = require('../utils/pagination');

async function listWarehouses(query) {
  const { page, limit, skip, sort } = parsePagination(query, {
    defaultLimit: 10,
    allowedSortFields: ['name', 'code', 'city', 'capacity', 'createdAt', 'isActive'],
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });

  const filter = {};
  if (query.city) {
    filter.city = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
  }
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true';
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { code: regex }, { city: regex }, { address: regex }];
  }

  const [warehouses, total] = await Promise.all([
    Warehouse.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Warehouse.countDocuments(filter),
  ]);

  const warehouseIds = warehouses.map((w) => w._id);
  const stockAgg = warehouseIds.length
    ? await Inventory.aggregate([
        { $match: { warehouse: { $in: warehouseIds } } },
        {
          $group: {
            _id: '$warehouse',
            totalQuantity: { $sum: '$quantity' },
            totalReserved: { $sum: '$reserved' },
            skuCount: { $sum: { $cond: [{ $gt: ['$quantity', 0] }, 1, 0] } },
          },
        },
      ])
    : [];

  const statsMap = new Map(
    stockAgg.map((entry) => [
      String(entry._id),
      {
        totalQuantity: entry.totalQuantity,
        totalReserved: entry.totalReserved,
        totalAvailable: Math.max(0, entry.totalQuantity - entry.totalReserved),
        skuCount: entry.skuCount,
      },
    ])
  );

  const items = warehouses.map((w) => {
    const stats = statsMap.get(String(w._id)) || {
      totalQuantity: 0,
      totalReserved: 0,
      totalAvailable: 0,
      skuCount: 0,
    };
    return {
      ...w,
      stats: {
        ...stats,
        utilizationPct: w.capacity > 0 ? Math.min(100, Math.round((stats.totalQuantity / w.capacity) * 100)) : 0,
      },
    };
  });

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function getWarehouseById(id) {
  const warehouse = await Warehouse.findById(id).lean();
  if (!warehouse) {
    throw new NotFoundError('Warehouse');
  }

  const inventory = await Inventory.find({ warehouse: id })
    .populate('product', 'sku name category unitPrice reorderPoint isActive')
    .lean();

  return {
    ...warehouse,
    inventory: inventory.map((inv) => ({
      ...inv,
      available: Math.max(0, inv.quantity - inv.reserved),
    })),
  };
}

async function createWarehouse(data, userId) {
  const existing = await Warehouse.findOne({ code: data.code.toUpperCase() });
  if (existing) {
    throw new ConflictError(`Warehouse with code '${data.code}' already exists`);
  }

  return Warehouse.create({
    ...data,
    createdBy: userId,
  });
}

async function updateWarehouse(id, data) {
  if (data.code) {
    const duplicate = await Warehouse.findOne({
      code: data.code.toUpperCase(),
      _id: { $ne: new mongoose.Types.ObjectId(id) },
    });
    if (duplicate) {
      throw new ConflictError(`Warehouse with code '${data.code}' already exists`);
    }
  }

  const warehouse = await Warehouse.findByIdAndUpdate(
    id,
    { $set: data },
    { new: true, runValidators: true }
  );

  if (!warehouse) {
    throw new NotFoundError('Warehouse');
  }

  return warehouse;
}

async function deleteWarehouse(id) {
  const warehouse = await Warehouse.findById(id);
  if (!warehouse) {
    throw new NotFoundError('Warehouse');
  }

  const [hasStock, hasOrders] = await Promise.all([
    Inventory.exists({ warehouse: id, $or: [{ quantity: { $gt: 0 } }, { reserved: { $gt: 0 } }] }),
    Order.exists({ 'items.warehouse': id }),
  ]);

  if (hasStock || hasOrders) {
    throw new ConflictError(
      'Cannot delete warehouse with existing inventory or order history. Deactivate it instead'
    );
  }

  await Inventory.deleteMany({ warehouse: id });
  await Warehouse.findByIdAndDelete(id);
  return warehouse;
}

module.exports = {
  listWarehouses,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
};
