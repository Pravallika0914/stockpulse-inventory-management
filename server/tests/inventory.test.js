const request = require('supertest');
const app = require('../src/app');
const { createUserAndLogin, createProduct, createWarehouse } = require('./helpers');

describe('Inventory & Stock Transfer API', () => {
  test('restocks, adjusts, transfers stock atomically, and logs movements', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const staff = await createUserAndLogin({ email: 'staff@inv.com', role: 'staff' });

    const product = await createProduct(token, { sku: 'INV-100', reorderPoint: 15 });
    const wh1 = await createWarehouse(token, { code: 'WH-A', name: 'Alpha Hub' });
    const wh2 = await createWarehouse(token, { code: 'WH-B', name: 'Beta Hub' });

    // Restock WH-A with 50 units
    const restockRes = await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        productId: product._id,
        warehouseId: wh1._id,
        quantityDelta: 50,
        reason: 'Inbound PO-441',
      });
    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.inventory.quantity).toBe(50);

    // Negative adjustment (-5 damaged)
    const adjRes = await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        productId: product._id,
        warehouseId: wh1._id,
        quantityDelta: -5,
        type: 'ADJUSTMENT',
        reason: 'Damaged during inspection',
      });
    expect(adjRes.status).toBe(200);
    expect(adjRes.body.data.inventory.quantity).toBe(45);

    // Transfer 35 units from WH-A to WH-B (leaves 10 in WH-A -> below reorderPoint 15)
    const transferRes = await request(app)
      .post('/api/inventory/transfer')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        productId: product._id,
        fromWarehouseId: wh1._id,
        toWarehouseId: wh2._id,
        quantity: 35,
        reason: 'Rebalancing East Coast stock',
      });

    expect(transferRes.status).toBe(200);
    expect(transferRes.body.data.sourceInventory.quantity).toBe(10);
    expect(transferRes.body.data.destinationInventory.quantity).toBe(35);

    // Check lowStockOnly filter returns WH-A (available 10 <= reorderPoint 15)
    const lowStockRes = await request(app)
      .get('/api/inventory?lowStockOnly=true')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(lowStockRes.status).toBe(200);
    expect(lowStockRes.body.data.length).toBe(1);
    expect(lowStockRes.body.data[0].warehouse.code).toBe('WH-A');

    // Check StockMovement audit trail
    const movementsRes = await request(app)
      .get(`/api/inventory/movements?productId=${product._id}`)
      .set('Authorization', `Bearer ${staff.token}`);
    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.data.length).toBe(4);
  });

  test('rejects transfer when source stock is insufficient and leaves quantities unchanged', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'INV-LOW' });
    const wh1 = await createWarehouse(token, { code: 'WH-SRC' });
    const wh2 = await createWarehouse(token, { code: 'WH-DST' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: wh1._id, quantityDelta: 4 });

    const transferRes = await request(app)
      .post('/api/inventory/transfer')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: product._id,
        fromWarehouseId: wh1._id,
        toWarehouseId: wh2._id,
        quantity: 10,
      });

    expect(transferRes.status).toBe(409);
    expect(transferRes.body.error.code).toBe('INSUFFICIENT_STOCK');

    const invRes = await request(app)
      .get(`/api/inventory?productId=${product._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(invRes.body.data.length).toBe(1);
    expect(invRes.body.data[0].quantity).toBe(4);
  });

  test('blocks negative adjustment that would reduce stock below reserved units', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'INV-RES-GUARD' });
    const warehouse = await createWarehouse(token, { code: 'WH-GUARD' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: warehouse._id, quantityDelta: 10 });

    // Reserve 7 units via order
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Guard Customer',
        customerEmail: 'guard@test.com',
        shippingAddress: '10 Guard Way, Seattle, WA',
        items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 7 }],
      });

    // Attempt to deduct 5 units (only 3 unreserved available) -> must fail with 409
    const badAdj = await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: product._id,
        warehouseId: warehouse._id,
        quantityDelta: -5,
        type: 'ADJUSTMENT',
        reason: 'Audit shrinkage',
      });

    expect(badAdj.status).toBe(409);
    expect(badAdj.body.error.code).toBe('INSUFFICIENT_STOCK');
  });
});
