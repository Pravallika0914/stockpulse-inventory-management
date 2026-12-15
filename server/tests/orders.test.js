const request = require('supertest');
const app = require('../src/app');
const Inventory = require('../src/models/Inventory');
const { createUserAndLogin, createProduct, createWarehouse } = require('./helpers');

describe('Orders, Stock Reservation & Concurrency API', () => {
  test('reserves stock on create, fulfills on ship, and tracks status history', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'ORD-P1', unitPrice: 50 });
    const warehouse = await createWarehouse(token, { code: 'WH-ORD' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: warehouse._id, quantityDelta: 20 });

    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Acme Corp',
        customerEmail: 'buyer@acme.com',
        shippingAddress: '500 Market St, San Francisco, CA',
        items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 6 }],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.totalAmount).toBe(300);
    expect(createRes.body.data.status).toBe('PENDING');
    const orderId = createRes.body.data._id;

    let inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(20);
    expect(inv.reserved).toBe(6);

    // Cannot jump straight to DELIVERED without shipping
    const invalidRes = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DELIVERED' });
    expect(invalidRes.status).toBe(409);

    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CONFIRMED' });

    const shipRes = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'SHIPPED', note: 'Carrier picked up' });

    expect(shipRes.status).toBe(200);
    expect(shipRes.body.data.status).toBe('SHIPPED');
    expect(shipRes.body.data.statusHistory.length).toBe(3);

    inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(14);
    expect(inv.reserved).toBe(0);

    // Cannot cancel an already shipped order
    const cancelShippedRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Too late' });
    expect(cancelShippedRes.status).toBe(409);
  });

  test('rolls back earlier line item reservations if a multi-item order fails on a later item', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const p1 = await createProduct(token, { sku: 'MULTI-1', unitPrice: 20 });
    const p2 = await createProduct(token, { sku: 'MULTI-2', unitPrice: 30 });
    const wh = await createWarehouse(token, { code: 'WH-MULTI' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p1._id, warehouseId: wh._id, quantityDelta: 10 });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p2._id, warehouseId: wh._id, quantityDelta: 2 });

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Rollback Test',
        customerEmail: 'rb@test.com',
        shippingAddress: '100 Rollback Ln, Austin, TX',
        items: [
          { productId: p1._id, warehouseId: wh._id, quantity: 5 },
          { productId: p2._id, warehouseId: wh._id, quantity: 5 }, // exceeds 2 available
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');

    // p1 must have 0 reserved (rolled back cleanly)
    const inv1 = await Inventory.findOne({ product: p1._id, warehouse: wh._id });
    expect(inv1.reserved).toBe(0);
    expect(inv1.quantity).toBe(10);
  });

  test('prevents overselling under concurrent order requests', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'RACE-1', unitPrice: 99 });
    const warehouse = await createWarehouse(token, { code: 'WH-RACE' });

    // Only 5 units in stock
    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: warehouse._id, quantityDelta: 5 });

    // 4 concurrent requests each trying to order 3 units (total demanded = 12 > 5)
    const makeOrderRequest = (idx) =>
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          customerName: `Concurrent Customer ${idx}`,
          customerEmail: `race${idx}@test.com`,
          shippingAddress: '777 Concurrency Blvd, Seattle, WA',
          items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 3 }],
        });

    const responses = await Promise.all([
      makeOrderRequest(1),
      makeOrderRequest(2),
      makeOrderRequest(3),
      makeOrderRequest(4),
    ]);

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(3);

    const inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(5);
    expect(inv.reserved).toBe(3);
  });

  test('releases reserved stock exactly once on order cancellation (even under concurrent cancels)', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'CANC-1', unitPrice: 40 });
    const warehouse = await createWarehouse(token, { code: 'WH-CANC' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: warehouse._id, quantityDelta: 10 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Cancel Tester',
        customerEmail: 'cancel@test.com',
        shippingAddress: '123 Cancel Ave, Dallas, TX',
        items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 4 }],
      });

    const orderId = orderRes.body.data._id;

    const [c1, c2] = await Promise.all([
      request(app)
        .post(`/api/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'Customer changed mind' }),
      request(app)
        .post(`/api/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'Duplicate cancel' }),
    ]);

    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(10);
    expect(inv.reserved).toBe(0);
  });

  test('restores available stock when cancelling a CONFIRMED order and completes SHIPPED -> DELIVERED', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'LIFE-1', unitPrice: 25 });
    const warehouse = await createWarehouse(token, { code: 'WH-LIFE' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product._id, warehouseId: warehouse._id, quantityDelta: 12 });

    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Confirmed Cancel',
        customerEmail: 'cc@test.com',
        shippingAddress: '123 State St, Austin, TX',
        items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 5 }],
      });

    await request(app)
      .patch(`/api/orders/${o1.body.data._id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CONFIRMED' });

    const cancelConfirmed = await request(app)
      .post(`/api/orders/${o1.body.data._id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Supplier delay' });

    expect(cancelConfirmed.status).toBe(200);
    expect(cancelConfirmed.body.data.status).toBe('CANCELLED');

    let inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(12);
    expect(inv.reserved).toBe(0);

    // Second order shipped -> delivered
    const o2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Full Delivery',
        customerEmail: 'fd@test.com',
        shippingAddress: '456 Oak St, Austin, TX',
        items: [{ productId: product._id, warehouseId: warehouse._id, quantity: 4 }],
      });

    await request(app)
      .patch(`/api/orders/${o2.body.data._id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'SHIPPED' });

    const deliverRes = await request(app)
      .patch(`/api/orders/${o2.body.data._id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DELIVERED', note: 'Signed by recipient' });

    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.status).toBe('DELIVERED');

    inv = await Inventory.findOne({ product: product._id, warehouse: warehouse._id });
    expect(inv.quantity).toBe(8);
    expect(inv.reserved).toBe(0);
  });
});
