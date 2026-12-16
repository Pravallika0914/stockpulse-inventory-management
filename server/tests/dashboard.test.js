const request = require('supertest');
const app = require('../src/app');
const { createUserAndLogin, createProduct, createWarehouse } = require('./helpers');

describe('Dashboard Analytics API', () => {
  test('returns accurate inventory valuations, order metrics, and low-stock alerts', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });

    const p1 = await createProduct(token, {
      sku: 'DASH-1',
      unitPrice: 100,
      costPrice: 60,
      reorderPoint: 10,
    });
    const p2 = await createProduct(token, {
      sku: 'DASH-2',
      unitPrice: 50,
      costPrice: 25,
      reorderPoint: 10,
    });
    const wh = await createWarehouse(token, { code: 'WH-DASH', capacity: 1000 });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p1._id, warehouseId: wh._id, quantityDelta: 15 });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p2._id, warehouseId: wh._id, quantityDelta: 4 }); // low stock (4 <= 10)

    // Create 1 active order (4 * 100 = 400) and 1 cancelled order (excluded from revenue)
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Active Buyer',
        customerEmail: 'active@buyer.com',
        shippingAddress: '101 Active St, Seattle, WA',
        items: [{ productId: p1._id, warehouseId: wh._id, quantity: 4 }],
      });

    const cancelOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Cancelled Buyer',
        customerEmail: 'cancelled@buyer.com',
        shippingAddress: '202 Cancel St, Seattle, WA',
        items: [{ productId: p1._id, warehouseId: wh._id, quantity: 2 }],
      });

    await request(app)
      .post(`/api/orders/${cancelOrderRes.body.data._id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Test cancellation' });

    const res = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const { catalog, inventory, orders, lowStockAlerts } = res.body.data;

    expect(catalog.totalProducts).toBe(2);
    expect(catalog.totalWarehouses).toBe(1);
    expect(inventory.totalOnHand).toBe(19);
    expect(inventory.totalReserved).toBe(4);
    expect(inventory.totalAvailable).toBe(15);
    expect(inventory.totalRetailValue).toBe(1700); // 15*100 + 4*50
    expect(inventory.totalCostValue).toBe(1000); // 15*60 + 4*25
    expect(orders.totalOrders).toBe(2);
    expect(orders.totalRevenue).toBe(400);
    expect(orders.cancelledCount).toBe(1);
    expect(lowStockAlerts.length).toBe(1);
    expect(lowStockAlerts[0].product.sku).toBe('DASH-2');
    expect(catalog.unstockedProductsCount).toBe(0);
  });

  test('accurately reports products, warehouses, and unstocked items when inventory and orders are empty', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });

    const emptyRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.catalog.totalProducts).toBe(0);
    expect(emptyRes.body.data.inventory.totalOnHand).toBe(0);
    expect(emptyRes.body.data.orders.totalOrders).toBe(0);

    await createProduct(token, { sku: 'UNSTOCKED-1', name: 'New Scanner', unitPrice: 120 });
    await createProduct(token, {
      sku: 'INACTIVE-1',
      name: 'Archived Item',
      unitPrice: 50,
      isActive: false,
    });
    await createWarehouse(token, { code: 'WH-EMPTY', name: 'Empty Hub', capacity: 5000 });

    const res = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const { catalog, inventory, orders, warehouseBreakdown, unstockedProducts } = res.body.data;

    expect(catalog.totalProducts).toBe(2);
    expect(catalog.activeProducts).toBe(1);
    expect(catalog.totalWarehouses).toBe(1);
    expect(catalog.activeWarehouses).toBe(1);
    expect(catalog.unstockedProductsCount).toBe(1);

    expect(unstockedProducts.length).toBe(1);
    expect(unstockedProducts[0].sku).toBe('UNSTOCKED-1');

    expect(warehouseBreakdown.length).toBe(1);
    expect(warehouseBreakdown[0].code).toBe('WH-EMPTY');
    expect(warehouseBreakdown[0].totalQuantity).toBe(0);
    expect(warehouseBreakdown[0].utilizationPct).toBe(0);

    expect(inventory.totalOnHand).toBe(0);
    expect(inventory.totalRetailValue).toBe(0);
    expect(orders.totalOrders).toBe(0);
    expect(orders.totalRevenue).toBe(0);
  });
});
