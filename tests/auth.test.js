const request = require('supertest');
const { createApp } = require('../src/app');

const app = createApp();

const validUser = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  password: 'SuperSecret123',
  nationality: 'FR',
  language: 'fr',
};

describe('POST /api/auth/register', () => {
  it('creates an account and returns a usable token', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(validUser.email);
  });

  it('rejects a duplicate email', async () => {
    await request(app).post('/api/auth/register').send({ ...validUser, email: 'dup@example.com' });
    const res = await request(app).post('/api/auth/register').send({ ...validUser, email: 'dup@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('email_error');
  });
});

describe('POST /api/auth/login', () => {
  const user = { ...validUser, email: 'login-test@example.com' };

  beforeAll(async () => {
    await request(app).post('/api/auth/register').send(user);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('REFUSES a wrong password (regression test for the v1 bug)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'totally-wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('wrong_password');
    expect(res.body.token).toBeUndefined();
  });

  it('locks the account after 5 failed attempts', async () => {
    const email = 'lockout-test@example.com';
    await request(app).post('/api/auth/register').send({ ...validUser, email });

    for (let i = 0; i < 4; i++) {
      const res = await request(app).post('/api/auth/login').send({ email, password: 'wrong' });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('wrong_password');
    }

    const fifth = await request(app).post('/api/auth/login').send({ email, password: 'wrong' });
    expect(fifth.status).toBe(401);
    expect(fifth.body.message).toBe('too_many_attempts');

    // Même avec le bon mot de passe, le compte reste verrouillé.
    const sixth = await request(app).post('/api/auth/login').send({ email, password: validUser.password });
    expect(sixth.status).toBe(429);
    expect(sixth.body.message).toBe('too_many_attempts');
  });
});

describe('Auth-protected routes', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/api/trips');
    expect(res.status).toBe(401);
  });
});
