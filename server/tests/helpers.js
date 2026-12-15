const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');

async function createUserAndLogin({
  name = 'Test Admin',
  email = 'admin@test.com',
  password = 'Password123!',
  role = 'admin',
} = {}) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
  });

  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password });

  return {
    user,
    token: res.body.data.token,
  };
}

async function createProduct(token, overrides = {}) {
  const payload = {
    sku: `SKU-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    name: 'Test Product',
    description: 'Product description',
    category: 'Electronics',
    unit: 'pcs',
    unitPrice: 100,
    costPrice: 60,
    reorderPoint: 10,
    ...overrides,
  };

  const res = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${token}`)
    .send(payload);

  return res.body.data;
}

async function createWarehouse(token, overrides = {}) {
  const payload = {
    code: `WH-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    name: 'Test Warehouse',
    address: '100 Main St',
    city: 'Seattle',
    state: 'WA',
    country: 'USA',
    capacity: 5000,
    ...overrides,
  };

  const res = await request(app)
    .post('/api/warehouses')
    .set('Authorization', `Bearer ${token}`)
    .send(payload);

  return res.body.data;
}

module.exports = {
  createUserAndLogin,
  createProduct,
  createWarehouse,
};
