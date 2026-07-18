const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { globalLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const paymentRoutes = require('./routes/payment');
const tripsRoutes = require('./routes/trips');
const supportRoutes = require('./routes/support');
const lawyersRoutes = require('./routes/lawyers');

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGINS === '*' ? true : (process.env.CORS_ORIGINS || '').split(','),
    })
  );
  app.use(express.json());
  app.use(globalLimiter);

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/payment', paymentRoutes);
  app.use('/api/trips', tripsRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/lawyers', lawyersRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
