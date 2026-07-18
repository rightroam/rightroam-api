require('dotenv').config();
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('REPLACE_ME')) {
  console.error('❌ JWT_SECRET manquant ou non configuré. Voir .env.example.');
  process.exit(1);
}
if (!process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY.includes('REPLACE_ME')) {
  console.warn('⚠️  STRIPE_SECRET_KEY non configuré — les paiements échoueront.');
}

const app = createApp();
app.listen(PORT, () => {
  console.log(`RightRoam backend listening on port ${PORT}`);
});
