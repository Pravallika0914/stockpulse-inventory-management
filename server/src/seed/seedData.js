const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const StockMovement = require('../models/StockMovement');
const Order = require('../models/Order');
const orderService = require('../services/orderService');
const logger = require('../utils/logger');

async function seedDatabase({ force = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    logger.info('Seed skipped: database already contains data');
    return { skipped: true };
  }

  if (force) {
    await Promise.all([
      Order.deleteMany({}),
      StockMovement.deleteMany({}),
      Inventory.deleteMany({}),
      Product.deleteMany({}),
      Warehouse.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const [adminHash, staffHash] = await Promise.all([
    bcrypt.hash('Admin123!', 12),
    bcrypt.hash('Staff123!', 12),
  ]);

  const [admin, staff] = await User.create([
    {
      name: 'Elena Vance',
      email: 'admin@smartinventory.io',
      passwordHash: adminHash,
      role: 'admin',
    },
    {
      name: 'Marcus Cole',
      email: 'staff@smartinventory.io',
      passwordHash: staffHash,
      role: 'staff',
    },
  ]);

  const warehouses = await Warehouse.create([
    {
      code: 'WH-SEA-01',
      name: 'Seattle Fulfillment Center',
      address: '4100 West Marginal Way SW',
      city: 'Seattle',
      state: 'WA',
      country: 'USA',
      capacity: 15000,
      contactEmail: 'sea-ops@smartinventory.io',
      createdBy: admin._id,
    },
    {
      code: 'WH-DAL-02',
      name: 'Dallas Central Hub',
      address: '2850 Intermodal Blvd',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      capacity: 20000,
      contactEmail: 'dal-ops@smartinventory.io',
      createdBy: admin._id,
    },
    {
      code: 'WH-NYC-03',
      name: 'Newark East Coast Depot',
      address: '920 Port Newark St',
      city: 'Newark',
      state: 'NJ',
      country: 'USA',
      capacity: 12000,
      contactEmail: 'nyc-ops@smartinventory.io',
      createdBy: admin._id,
    },
  ]);

  const [sea, dal, nyc] = warehouses;

  const products = await Product.create([
    {
      sku: 'ELEC-1001',
      name: 'Industrial Barcode Scanner Pro',
      description: 'Wireless 2D omnidirectional handheld barcode scanner with charging cradle.',
      category: 'Electronics',
      unit: 'pcs',
      unitPrice: 189.99,
      costPrice: 112.0,
      reorderPoint: 15,
      createdBy: admin._id,
    },
    {
      sku: 'ELEC-1002',
      name: 'Thermal Shipping Label Printer',
      description: 'High-speed 4x6 direct thermal printer for warehouse shipping labels.',
      category: 'Electronics',
      unit: 'pcs',
      unitPrice: 249.5,
      costPrice: 145.0,
      reorderPoint: 10,
      createdBy: admin._id,
    },
    {
      sku: 'PACK-2001',
      name: 'Heavy-Duty Corrugated Box (18x14x12)',
      description: 'Double-wall 44 ECT kraft shipping cartons, bundle of 25.',
      category: 'Packaging',
      unit: 'bundle',
      unitPrice: 42.0,
      costPrice: 24.5,
      reorderPoint: 40,
      createdBy: admin._id,
    },
    {
      sku: 'PACK-2002',
      name: 'Reinforced Kraft Packing Tape (6-Pack)',
      description: 'Water-activated fiberglass-reinforced gummed carton sealing tape.',
      category: 'Packaging',
      unit: 'pack',
      unitPrice: 28.75,
      costPrice: 14.0,
      reorderPoint: 35,
      createdBy: admin._id,
    },
    {
      sku: 'HDW-3001',
      name: 'Steel Pallet Racking Beam (96-inch)',
      description: 'Structural teardrop pallet rack crossbeam rated for 5,400 lbs per pair.',
      category: 'Hardware',
      unit: 'pcs',
      unitPrice: 78.0,
      costPrice: 49.0,
      reorderPoint: 20,
      createdBy: admin._id,
    },
    {
      sku: 'SAFE-4001',
      name: 'ANSI Class 2 High-Visibility Safety Vest',
      description: 'Breathable mesh safety vest with reflective striping and ID pocket.',
      category: 'Safety',
      unit: 'pcs',
      unitPrice: 19.5,
      costPrice: 8.75,
      reorderPoint: 25,
      createdBy: admin._id,
    },
    {
      sku: 'NET-5001',
      name: 'Enterprise Wi-Fi 6E Warehouse Access Point',
      description: 'Ruggedized indoor/outdoor dual-band access point with PoE+ support.',
      category: 'Networking',
      unit: 'pcs',
      unitPrice: 429.0,
      costPrice: 265.0,
      reorderPoint: 8,
      createdBy: admin._id,
    },
    {
      sku: 'MAT-6001',
      name: 'Hydraulic Pallet Jack (5,500 lb)',
      description: 'Heavy-duty manual pallet truck with polyurethane steer and load wheels.',
      category: 'Material Handling',
      unit: 'unit',
      unitPrice: 540.0,
      costPrice: 340.0,
      reorderPoint: 5,
      createdBy: admin._id,
    },
  ]);

  const inventorySeed = [
    { product: products[0], warehouse: sea, quantity: 48 },
    { product: products[0], warehouse: dal, quantity: 32 },
    { product: products[0], warehouse: nyc, quantity: 9 }, // low stock
    { product: products[1], warehouse: sea, quantity: 22 },
    { product: products[1], warehouse: dal, quantity: 7 }, // low stock
    { product: products[2], warehouse: sea, quantity: 140 },
    { product: products[2], warehouse: dal, quantity: 220 },
    { product: products[2], warehouse: nyc, quantity: 30 }, // low stock
    { product: products[3], warehouse: sea, quantity: 95 },
    { product: products[3], warehouse: nyc, quantity: 60 },
    { product: products[4], warehouse: dal, quantity: 80 },
    { product: products[4], warehouse: nyc, quantity: 14 }, // low stock
    { product: products[5], warehouse: sea, quantity: 110 },
    { product: products[5], warehouse: dal, quantity: 75 },
    { product: products[6], warehouse: sea, quantity: 18 },
    { product: products[6], warehouse: nyc, quantity: 4 }, // low stock
    { product: products[7], warehouse: dal, quantity: 12 },
    { product: products[7], warehouse: sea, quantity: 3 }, // low stock
  ];

  const createdInventory = await Inventory.create(
    inventorySeed.map((row) => ({
      product: row.product._id,
      warehouse: row.warehouse._id,
      quantity: row.quantity,
      reserved: 0,
      lastRestockedAt: new Date(),
    }))
  );

  await StockMovement.insertMany(
    createdInventory.map((inv) => ({
      product: inv.product,
      warehouse: inv.warehouse,
      type: 'RESTOCK',
      quantityDelta: inv.quantity,
      reservedDelta: 0,
      previousQuantity: 0,
      newQuantity: inv.quantity,
      previousReserved: 0,
      newReserved: 0,
      reason: 'Initial warehouse stock load',
      performedBy: admin._id,
    }))
  );

  // Create real orders via orderService so stock reservation and movements are genuine
  const order1 = await orderService.createOrder(
    {
      customerName: 'Cascade Logistics LLC',
      customerEmail: 'procurement@cascadelogistics.com',
      shippingAddress: '1420 Harbor Island Rd, Seattle, WA 98134',
      notes: 'Priority fulfillment requested',
      items: [
        { productId: String(products[0]._id), warehouseId: String(sea._id), quantity: 5 },
        { productId: String(products[2]._id), warehouseId: String(sea._id), quantity: 15 },
      ],
    },
    staff._id
  );
  await orderService.updateOrderStatus(order1._id, { status: 'CONFIRMED', note: 'Payment verified' }, admin._id);
  await orderService.updateOrderStatus(order1._id, { status: 'SHIPPED', note: 'Dispatched via UPS Freight' }, staff._id);

  const order2 = await orderService.createOrder(
    {
      customerName: 'Lone Star Distribution',
      customerEmail: 'orders@lonestardist.com',
      shippingAddress: '700 Stemmons Fwy, Dallas, TX 75207',
      notes: 'Dock 4 delivery window 9am-2pm',
      items: [
        { productId: String(products[1]._id), warehouseId: String(dal._id), quantity: 3 },
        { productId: String(products[4]._id), warehouseId: String(dal._id), quantity: 10 },
      ],
    },
    staff._id
  );
  await orderService.updateOrderStatus(order2._id, { status: 'CONFIRMED', note: 'Allocated at Dallas hub' }, admin._id);

  await orderService.createOrder(
    {
      customerName: 'Atlantic Retail Partners',
      customerEmail: 'receiving@atlanticretail.com',
      shippingAddress: '55 Meadowlands Pkwy, Secaucus, NJ 07094',
      notes: 'Standard ground shipping',
      items: [
        { productId: String(products[3]._id), warehouseId: String(nyc._id), quantity: 8 },
        { productId: String(products[6]._id), warehouseId: String(nyc._id), quantity: 2 },
      ],
    },
    admin._id
  );

  logger.info('Database seeded successfully', {
    users: 2,
    warehouses: warehouses.length,
    products: products.length,
    inventoryRecords: createdInventory.length,
  });

  return { skipped: false };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDatabase(env.mongodbUri);
      await seedDatabase({ force: process.argv.includes('--force') });
      await disconnectDatabase();
      process.exit(0);
    } catch (err) {
      console.error('Seed error:', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedDatabase };
