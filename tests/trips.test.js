const request = require('supertest');
const { createApp } = require('../src/app');

const app = createApp();

async function registerAndLogin(email) {
  await request(app).post('/api/auth/register').send({
    firstName: 'Test', lastName: 'User', email, password: 'SuperSecret123',
    nationality: 'FR', language: 'fr',
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'SuperSecret123' });
  return res.body.token;
}

describe('POST /api/trips', () => {
  it('creates a trip with valid dates', async () => {
    const token = await registerAndLogin('trip-user1@example.com');
    const res = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${token}`)
      .send({
        countryCode: 'ES',
        countryName: 'Espagne',
        city: 'Madrid',
        startDate: '2026-08-01',
        endDate: '2026-08-10',
      });
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
  });

  it('rejects a return date before the departure date', async () => {
    const token = await registerAndLogin('trip-user2@example.com');
    const res = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${token}`)
      .send({
        countryCode: 'ES',
        countryName: 'Espagne',
        city: 'Madrid',
        startDate: '2026-08-10',
        endDate: '2026-08-01',
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('invalid_date_range');
  });

  it('only returns trips belonging to the authenticated user', async () => {
    const tokenA = await registerAndLogin('trip-userA@example.com');
    const tokenB = await registerAndLogin('trip-userB@example.com');

    await request(app).post('/api/trips').set('Authorization', `Bearer ${tokenA}`).send({
      countryCode: 'FR', countryName: 'France', city: 'Paris', startDate: '2026-09-01', endDate: '2026-09-05',
    });

    const resB = await request(app).get('/api/trips').set('Authorization', `Bearer ${tokenB}`);
    expect(resB.status).toBe(200);
    expect(resB.body.trips).toHaveLength(0);

    const resA = await request(app).get('/api/trips').set('Authorization', `Bearer ${tokenA}`);
    expect(resA.body.trips).toHaveLength(1);
  });
});
