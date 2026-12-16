const request = require('supertest');
const app = require('../src/app');
const { createUserAndLogin, createProduct, createWarehouse } = require('./helpers');

describe('Products API', () => {
  test('supports full CRUD lifecycle for Admin', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });

    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sku: 'prd-100',
        name: 'Wireless Scanner',
        description: '2D handheld scanner',
        category: 'Electronics',
        unitPrice: 120.5,
        costPrice: 70,
        reorderPoint: 15,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.sku).toBe('PRD-100');
    const productId = createRes.body.data._id;

    const getRes = await request(app)
      .get(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.name).toBe('Wireless Scanner');

    const updateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ unitPrice: 135, name: 'Wireless Scanner v2' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.unitPrice).toBe(135);

    const deleteRes = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);

    const afterDeleteRes = await request(app)
      .get(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(afterDeleteRes.status).toBe(404);
  });

  test('supports search, category filtering, sorting, and pagination', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });

    await createProduct(token, { sku: 'EL-1', name: 'Alpha Sensor', category: 'Electronics', unitPrice: 50 });
    await createProduct(token, { sku: 'EL-2', name: 'Beta Router', category: 'Electronics', unitPrice: 200 });
    await createProduct(token, { sku: 'PK-1', name: 'Kraft Box', category: 'Packaging', unitPrice: 25 });
    await createProduct(token, { sku: 'EL-3', name: 'Gamma Switch', category: 'Electronics', unitPrice: 120 });

    const res = await request(app)
      .get('/api/products?category=Electronics&sortBy=unitPrice&sortOrder=asc&page=1&limit=2')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].sku).toBe('EL-1');
    expect(res.body.data[1].sku).toBe('EL-3');
    expect(res.body.pagination.total).toBe(3);
    expect(res.body.pagination.totalPages).toBe(2);

    const searchRes = await request(app)
      .get('/api/products?search=Router')
      .set('Authorization', `Bearer ${token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);
    expect(searchRes.body.data[0].sku).toBe('EL-2');
  });

  test('prevents duplicate SKU and blocks deleting product with active stock', async () => {
    const { token } = await createUserAndLogin({ role: 'admin' });
    const product = await createProduct(token, { sku: 'UNIQ-1' });
    const warehouse = await createWarehouse(token, { code: 'WH-1' });

    const dupRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sku: 'uniq-1',
        name: 'Duplicate SKU',
        category: 'Electronics',
        unitPrice: 40,
      });
    expect(dupRes.status).toBe(409);

    await request(app)
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: product._id,
        warehouseId: warehouse._id,
        quantityDelta: 10,
      });

    const delRes = await request(app)
      .delete(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(409);
  });

  test('allows Staff read access while restricting product create/update/delete to Admin', async () => {
    const admin = await createUserAndLogin({ email: 'admin-prod@test.com', role: 'admin' });
    const staff = await createUserAndLogin({
      name: 'Staff Operator',
      email: 'staff-prod@test.com',
      role: 'staff',
    });

    const product = await createProduct(admin.token, { sku: 'RBAC-100', name: 'RBAC Scanner' });

    // Staff can list and read product details
    const staffListRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(staffListRes.status).toBe(200);
    expect(staffListRes.body.data.length).toBe(1);

    const staffGetRes = await request(app)
      .get(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${staff.token}`);
    expect(staffGetRes.status).toBe(200);
    expect(staffGetRes.body.data.sku).toBe('RBAC-100');

    // Staff is blocked from creating, updating, or deleting products
    const staffCreateRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        sku: 'RBAC-200',
        name: 'Unauthorized Product',
        category: 'Electronics',
        unitPrice: 99,
      });
    expect(staffCreateRes.status).toBe(403);
    expect(staffCreateRes.body.error.code).toBe('FORBIDDEN');

    const staffUpdateRes = await request(app)
      .put(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ unitPrice: 150 });
    expect(staffUpdateRes.status).toBe(403);
    expect(staffUpdateRes.body.error.code).toBe('FORBIDDEN');

    const staffDeleteRes = await request(app)
      .delete(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${staff.token}`);
    expect(staffDeleteRes.status).toBe(403);
    expect(staffDeleteRes.body.error.code).toBe('FORBIDDEN');
  });
});
