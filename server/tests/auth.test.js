const request = require('supertest');
const app = require('../src/app');
const { createUserAndLogin } = require('./helpers');

describe('Auth & RBAC API', () => {
  test('registers a new staff user and excludes passwordHash', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice Staff',
        email: 'alice@example.com',
        password: 'StrongPassword1!',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('alice@example.com');
    expect(res.body.data.user.role).toBe('staff');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  test('validates registration input and returns 400 with field details', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  test('logs in and invalidates token on server-side logout', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Session User',
      email: 'session@example.com',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'session@example.com',
      password: 'Password123!',
    });

    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('session@example.com');

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogoutRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogoutRes.status).toBe(401);
  });

  test('rejects invalid credentials with 401', async () => {
    await createUserAndLogin({ email: 'valid@example.com', password: 'Password123!' });

    const res = await request(app).post('/api/auth/login').send({
      email: 'valid@example.com',
      password: 'WrongPassword!',
    });

    expect(res.status).toBe(401);
  });

  test('enforces Admin-only RBAC on user management and product mutations', async () => {
    const admin = await createUserAndLogin({ email: 'admin@test.com', role: 'admin' });
    const staff = await createUserAndLogin({
      name: 'Staff User',
      email: 'staff@test.com',
      role: 'staff',
    });

    const staffUsersRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(staffUsersRes.status).toBe(403);

    const staffCreateProduct = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        sku: 'TEST-1',
        name: 'Forbidden Product',
        category: 'Electronics',
        unitPrice: 50,
      });
    expect(staffCreateProduct.status).toBe(403);

    const adminUsersRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminUsersRes.status).toBe(200);
    expect(adminUsersRes.body.data.length).toBe(2);

    // Admin promotes staff -> admin, and deactivates/reactivates
    const promoteRes = await request(app)
      .patch(`/api/users/${staff.user._id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'admin' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.role).toBe('admin');

    const deactivateRes = await request(app)
      .patch(`/api/users/${staff.user._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.isActive).toBe(false);
  });

  test('returns 400 INVALID_JSON on malformed JSON payload', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "bad"');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
