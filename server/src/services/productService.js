const mongoose = require('mongoose');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const { ConflictError, NotFoundError } = require('../utils/errors');
const { parsePagination, buildPaginationMeta, escapeRegex } = require('../utils/pagination');

async function listProducts(query) {
  const { page, limit, skip, sort } = parsePagination(query, {
    defaultLimit: 10,
    allowedSortFields: ['name', 'sku', 'category', 'unitPrice', 'costPrice', 'reorderPoint', 'createdAt'],
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });

  const filter = {};
  if (query.category) {
    filter.category = query.category;
  }
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true';
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.unitPrice = {};
    if (query.minPrice !== undefined) filter.unitPrice.$gte = Number(query.minPrice);
    if (query.maxPrice !== undefined) filter.unitPrice.$lte = Number(query.maxPrice);
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { description: regex }, { category: regex }];
  }

  const [products, total, categories] = await Promise.all([
    Product.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
    Product.distinct('category'),
  ]);

  const productIds = products.map((p) => p._id);
  const stockAgg = productIds.length
    ? await Inventory.aggregate([
        { $match: { product: { $in: productIds } } },
        {
          $group: {
            _id: '$product',
            totalQuantity: { $sum: '$quantity' },
            totalReserved: { $sum: '$reserved' },
          },
        },
      ])
    : [];

  const stockMap = new Map(
    stockAgg.map((entry) => [
      String(entry._id),
      {
        totalQuantity: entry.totalQuantity,
        totalReserved: entry.totalReserved,
        totalAvailable: Math.max(0, entry.totalQuantity - entry.totalReserved),
      },
    ])
  );

  const items = products.map((p) => {
    const summary = stockMap.get(String(p._id)) || {
      totalQuantity: 0,
      totalReserved: 0,
      totalAvailable: 0,
    };
    return { ...p, stockSummary: summary };
  });

  return {
    items,
    categories: categories.sort(),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function getProductById(id) {
  const product = await Product.findById(id).lean();
  if (!product) {
    throw new NotFoundError('Product');
  }

  const inventory = await Inventory.find({ product: id })
    .populate('warehouse', 'code name city state isActive')
    .lean();

  const enrichedInventory = inventory.map((inv) => ({
    ...inv,
    available: Math.max(0, inv.quantity - inv.reserved),
  }));

  return {
    ...product,
    inventory: enrichedInventory,
  };
}

async function createProduct(data, userId) {
  const existing = await Product.findOne({ sku: data.sku.toUpperCase() });
  if (existing) {
    throw new ConflictError(`Product with SKU '${data.sku}' already exists`);
  }

  return Product.create({
    ...data,
    createdBy: userId,
  });
}

async function updateProduct(id, data) {
  if (data.sku) {
    const duplicate = await Product.findOne({
      sku: data.sku.toUpperCase(),
      _id: { $ne: new mongoose.Types.ObjectId(id) },
    });
    if (duplicate) {
      throw new ConflictError(`Product with SKU '${data.sku}' already exists`);
    }
  }

  const product = await Product.findByIdAndUpdate(
    id,
    { $set: data },
    { new: true, runValidators: true }
  );

  if (!product) {
    throw new NotFoundError('Product');
  }

  return product;
}

async function deleteProduct(id) {
  const product = await Product.findById(id);
  if (!product) {
    throw new NotFoundError('Product');
  }

  const [hasStock, hasOrders] = await Promise.all([
    Inventory.exists({ product: id, $or: [{ quantity: { $gt: 0 } }, { reserved: { $gt: 0 } }] }),
    Order.exists({ 'items.product': id }),
  ]);

  if (hasStock || hasOrders) {
    throw new ConflictError(
      'Cannot delete product with existing inventory or order history. Deactivate it instead'
    );
  }

  await Inventory.deleteMany({ product: id });
  await Product.findByIdAndDelete(id);
  return product;
}

module.exports = {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
