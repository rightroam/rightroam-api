const os = require('os');
const path = require('path');

process.env.DATABASE_PATH = path.join(os.tmpdir(), `rightroam-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_not_real';
process.env.CORS_ORIGINS = '*';
