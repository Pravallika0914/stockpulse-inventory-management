const request = require('supertest');
const app = require('../src/app');
const { createUserAndLogin, createProduct, createWarehouse } = require('./helpers');

describe('Warehouses API', () => {
  test('supports warehouse CRUD, filtering, and RBAC restrictions', async () => {
    const admin = await createUserAndLogin({ email: 'admin@wh.com', role: 'admin' });
    const staff = await createUserAndLogin({ email: 'staff@wh.com', role: 'staff' });

    const createRes = await request(app)
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        code: 'wh-sea',
        name: 'Seattle Hub',
        address: '100 Pier Way',
        city: 'Seattle',
        state: 'WA',
        capacity: 8000,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.code).toBe('WH-SEA');
    const whId = createRes.body.data._id;

    // Staff cannot create or delete warehouses
    const staffCreate = await request(app)
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        code: 'WH-DEN',
        name: 'Denver',
        address: '200 Mile High',
        city: 'Denver',
      });
    expect(staffCreate.status).toBe(403);

    // Staff can list warehouses
    const listRes = await request(app)
      .get('/api/warehouses?city=Seattle')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);

    const updateRes = await request(app)
      .put(`/api/warehouses/${whId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ capacity: 12000 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.capacity).toBe(12000);

    const deleteRes = await request(app)
      .delete(`/api/warehouses/${whId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deleteRes.status).toBe(200);
  });

  test('prevents deleting a warehouse that holds stock', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token);
    const warehouse = await createWarehouse(token, { code: 'WH-HOLD' });

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: product._id,
        warehouseId: warehouse._id,
        quantityDelta: 5,
      });

    const delRes = await request(app)
      .delete(`/api/warehouses/${warehouse._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(409);
  });
});
