const Stripe = require('stripe');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Les prix vivent côté serveur, jamais côté client, pour qu'un utilisateur
// ne puisse pas falsifier le montant payé en modifiant l'app.
const PLAN_PRICES_CENTS = {
  per_trip: 199,
  monthly: 399,
  annual: 2999,
  family: 699,
  family_annual: 4999,
};

function amountForPlan(planId) {
  const cents = PLAN_PRICES_CENTS[planId];
  if (!cents) return null;
  return cents;
}

async function createPaymentIntent({ planId, userId }) {
  const amount = amountForPlan(planId);
  if (amount === null) return null;

  const intent = await stripe.paymentIntents.create({
    amount,
    currency: 'eur',
    metadata: { planId, userId },
    automatic_payment_methods: { enabled: true },
  });
  return intent;
}

async function retrievePaymentIntent(id) {
  return stripe.paymentIntents.retrieve(id);
}

module.exports = { createPaymentIntent, retrievePaymentIntent, amountForPlan, PLAN_PRICES_CENTS };
