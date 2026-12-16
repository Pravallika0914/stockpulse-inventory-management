const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const StockMovement = require('../models/StockMovement');

async function getDashboardSummary() {
  const [
    totalProducts,
    activeProducts,
    totalWarehouses,
    activeWarehouses,
    inventoryStats,
    lowStockFacet,
    unstockedFacet,
    warehouseBreakdown,
    orderStatsByStatus,
    recentOrders,
    recentMovements,
  ] = await Promise.all([
    Product.countDocuments(),
    Product.countDocuments({ isActive: true }),
    Warehouse.countDocuments(),
    Warehouse.countDocuments({ isActive: true }),
    Inventory.aggregate([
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
        $group: {
          _id: null,
          totalOnHand: { $sum: '$quantity' },
          totalReserved: { $sum: '$reserved' },
          totalAvailable: {
            $sum: { $max: [0, { $subtract: ['$quantity', '$reserved'] }] },
          },
          totalRetailValue: {
            $sum: { $multiply: ['$quantity', '$productDoc.unitPrice'] },
          },
          totalCostValue: {
            $sum: { $multiply: ['$quantity', '$productDoc.costPrice'] },
          },
          outOfStockCount: {
            $sum: {
              $cond: [{ $lte: [{ $subtract: ['$quantity', '$reserved'] }, 0] }, 1, 0],
            },
          },
        },
      },
    ]),
    Inventory.aggregate([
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
        $match: {
          'productDoc.isActive': true,
          'warehouseDoc.isActive': true,
        },
      },
      {
        $addFields: {
          available: { $max: [0, { $subtract: ['$quantity', '$reserved'] }] },
          effectiveReorderPoint: { $ifNull: ['$reorderPoint', '$productDoc.reorderPoint'] },
        },
      },
      {
        $match: {
          $expr: { $lte: ['$available', '$effectiveReorderPoint'] },
        },
      },
      {
        $facet: {
          items: [
            { $sort: { available: 1, updatedAt: -1 } },
            { $limit: 15 },
            {
              $project: {
                _id: 1,
                quantity: 1,
                reserved: 1,
                available: 1,
                effectiveReorderPoint: 1,
                product: {
                  _id: '$productDoc._id',
                  sku: '$productDoc.sku',
                  name: '$productDoc.name',
                  category: '$productDoc.category',
                },
                warehouse: {
                  _id: '$warehouseDoc._id',
                  code: '$warehouseDoc.code',
                  name: '$warehouseDoc.name',
                },
              },
            },
          ],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]),
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: 'inventories',
          localField: '_id',
          foreignField: 'product',
          as: 'inventoryDocs',
        },
      },
      {
        $addFields: {
          totalQuantity: { $sum: '$inventoryDocs.quantity' },
        },
      },
      { $match: { totalQuantity: { $lte: 0 } } },
      {
        $facet: {
          items: [
            { $sort: { createdAt: -1 } },
            { $limit: 10 },
            {
              $project: {
                _id: 1,
                sku: 1,
                name: 1,
                category: 1,
                unitPrice: 1,
                reorderPoint: 1,
              },
            },
          ],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]),
    Warehouse.aggregate([
      {
        $lookup: {
          from: 'inventories',
          localField: '_id',
          foreignField: 'warehouse',
          as: 'inventoryDocs',
        },
      },
      {
        $project: {
          _id: 1,
          code: 1,
          name: 1,
          capacity: 1,
          isActive: 1,
          totalQuantity: { $sum: '$inventoryDocs.quantity' },
          totalReserved: { $sum: '$inventoryDocs.reserved' },
          skuCount: {
            $size: {
              $filter: {
                input: '$inventoryDocs',
                as: 'inv',
                cond: { $gt: ['$$inv.quantity', 0] },
              },
            },
          },
        },
      },
      { $sort: { totalQuantity: -1, code: 1 } },
    ]),
    Order.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          revenue: { $sum: '$totalAmount' },
        },
      },
    ]),
    Order.find()
      .sort({ createdAt: -1 })
      .limit(6)
      .select('orderNumber customerName status totalAmount createdAt items')
      .lean(),
    StockMovement.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('product', 'sku name')
      .populate('warehouse', 'code name')
      .populate('performedBy', 'name')
      .lean(),
  ]);

  const invSummary = inventoryStats[0] || {
    totalOnHand: 0,
    totalReserved: 0,
    totalAvailable: 0,
    totalRetailValue: 0,
    totalCostValue: 0,
    outOfStockCount: 0,
  };

  const lowStockAlerts = lowStockFacet[0]?.items || [];
  const lowStockCount = lowStockFacet[0]?.totalCount?.[0]?.count || 0;

  const unstockedProducts = unstockedFacet[0]?.items || [];
  const unstockedProductsCount = unstockedFacet[0]?.totalCount?.[0]?.count || 0;

  const statusBreakdown = {};
  let totalOrders = 0;
  let totalRevenue = 0;

  for (const row of orderStatsByStatus) {
    statusBreakdown[row._id] = {
      count: row.count,
      revenue: Math.round(row.revenue * 100) / 100,
    };
    totalOrders += row.count;
    if (row._id !== 'CANCELLED') {
      totalRevenue += row.revenue;
    }
  }

  return {
    catalog: {
      totalProducts,
      activeProducts,
      totalWarehouses,
      activeWarehouses,
      unstockedProductsCount,
    },
    inventory: {
      totalOnHand: invSummary.totalOnHand,
      totalReserved: invSummary.totalReserved,
      totalAvailable: invSummary.totalAvailable,
      totalRetailValue: Math.round(invSummary.totalRetailValue * 100) / 100,
      totalCostValue: Math.round(invSummary.totalCostValue * 100) / 100,
      outOfStockCount: invSummary.outOfStockCount,
      lowStockCount,
    },
    orders: {
      totalOrders,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      pendingCount: statusBreakdown.PENDING?.count || 0,
      processingCount:
        (statusBreakdown.CONFIRMED?.count || 0) + (statusBreakdown.PROCESSING?.count || 0),
      shippedCount: statusBreakdown.SHIPPED?.count || 0,
      deliveredCount: statusBreakdown.DELIVERED?.count || 0,
      cancelledCount: statusBreakdown.CANCELLED?.count || 0,
      statusBreakdown,
    },
    lowStockAlerts,
    unstockedProducts,
    warehouseBreakdown: warehouseBreakdown.map((w) => ({
      ...w,
      available: Math.max(0, w.totalQuantity - w.totalReserved),
      utilizationPct:
        w.capacity > 0 ? Math.min(100, Math.round((w.totalQuantity / w.capacity) * 100)) : 0,
    })),
    recentOrders,
    recentMovements,
  };
}

module.exports = {
  getDashboardSummary,
};
