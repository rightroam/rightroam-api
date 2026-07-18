jest.mock('../src/services/stripeService', () => ({
  createPaymentIntent: jest.fn(),
  retrievePaymentIntent: jest.fn(),
  amountForPlan: jest.fn(() => 199),
}));

const request = require('supertest');
const { createApp } = require('../src/app');
const stripeService = require('../src/services/stripeService');

const app = createApp();

async function registerAndLogin(email) {
  await request(app).post('/api/auth/register').send({
    firstName: 'Test', lastName: 'User', email, password: 'SuperSecret123',
    nationality: 'FR', language: 'fr',
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'SuperSecret123' });
  return { token: res.body.token, userId: res.body.user.id };
}

describe('POST /api/payment/create-intent', () => {
  it('creates a subscription record in "pending" state and returns a client secret', async () => {
    const { token } = await registerAndLogin('pay-user1@example.com');
    stripeService.createPaymentIntent.mockResolvedValue({
      id: 'pi_test_123',
      client_secret: 'pi_test_123_secret_abc',
    });

    const res = await request(app)
      .post('/api/payment/create-intent')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: 'per_trip', familyMemberCount: 0 });

    expect(res.status).toBe(200);
    expect(res.body.clientSecret).toBe('pi_test_123_secret_abc');
  });
});

describe('POST /api/payment/confirm', () => {
  it('REFUSES to activate a subscription if Stripe says the payment did not succeed', async () => {
    const { token } = await registerAndLogin('pay-user2@example.com');
    stripeService.createPaymentIntent.mockResolvedValue({
      id: 'pi_test_456',
      client_secret: 'pi_test_456_secret_abc',
    });
    await request(app)
      .post('/api/payment/create-intent')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: 'per_trip', familyMemberCount: 0 });

    // Simule un paiement qui a échoué ou a été annulé côté Stripe.
    stripeService.retrievePaymentIntent.mockResolvedValue({
      status: 'requires_payment_method',
      metadata: { planId: 'per_trip', userId: 'someone' },
      amount: 199,
    });

    const res = await request(app)
      .post('/api/payment/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentIntentId: 'pi_test_456' });

    expect(res.status).toBe(402);
    expect(res.body.message).toBe('payment_error');
  });

  it('activates the subscription only when Stripe confirms success for the right user', async () => {
    const { token, userId } = await registerAndLogin('pay-user3@example.com');
    stripeService.createPaymentIntent.mockResolvedValue({
      id: 'pi_test_789',
      client_secret: 'pi_test_789_secret_abc',
    });
    await request(app)
      .post('/api/payment/create-intent')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: 'per_trip', familyMemberCount: 0 });

    stripeService.retrievePaymentIntent.mockResolvedValue({
      status: 'succeeded',
      metadata: { planId: 'per_trip', userId },
      amount: 199,
    });

    const res = await request(app)
      .post('/api/payment/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentIntentId: 'pi_test_789' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const history = await request(app).get('/api/payment/history').set('Authorization', `Bearer ${token}`);
    expect(history.body.records).toHaveLength(1);
    expect(history.body.records[0].status).toBe('succeeded');
  });

  it('refuses to activate if the PaymentIntent belongs to a different user', async () => {
    const { token } = await registerAndLogin('pay-user4@example.com');
    stripeService.createPaymentIntent.mockResolvedValue({
      id: 'pi_test_999',
      client_secret: 'pi_test_999_secret_abc',
    });
    await request(app)
      .post('/api/payment/create-intent')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: 'per_trip', familyMemberCount: 0 });

    stripeService.retrievePaymentIntent.mockResolvedValue({
      status: 'succeeded',
      metadata: { planId: 'per_trip', userId: 'someone-else-entirely' },
      amount: 199,
    });

    const res = await request(app)
      .post('/api/payment/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentIntentId: 'pi_test_999' });

    expect(res.status).toBe(403);
  });
});
