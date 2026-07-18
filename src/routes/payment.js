const express = require('express');
const { z } = require('zod');
const db = require('../db/init');
const { generateId } = require('../services/idGenerator');
const { requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');
const stripeService = require('../services/stripeService');

const router = express.Router();

// POST /payment/create-intent
router.post('/create-intent', requireAuth, async (req, res, next) => {
  try {
    const { planId, familyMemberCount } = z
      .object({ planId: z.string(), familyMemberCount: z.number().int().min(0).max(4) })
      .parse(req.body);

    const intent = await stripeService.createPaymentIntent({ planId, userId: req.userId });
    if (!intent) throw new ApiError(400, 'required_field', 'invalid_plan');

    const subId = generateId('sub');
    db.prepare(
      `INSERT INTO subscriptions (id, user_id, plan_id, family_member_count, status, stripe_payment_intent_id)
       VALUES (?, ?, ?, ?, 'pending', ?)`
    ).run(subId, req.userId, planId, familyMemberCount, intent.id);

    res.json({
      clientSecret: intent.client_secret,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
    });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

// POST /payment/confirm
// IMPORTANT : on ne fait JAMAIS confiance au client pour dire "j'ai payé".
// On revérifie le statut directement auprès de Stripe avant d'activer quoi
// que ce soit — c'est la seule source de vérité acceptable.
router.post('/confirm', requireAuth, async (req, res, next) => {
  try {
    const { paymentIntentId } = z.object({ paymentIntentId: z.string() }).parse(req.body);
    const intent = await stripeService.retrievePaymentIntent(paymentIntentId);

    if (intent.status !== 'succeeded') {
      throw new ApiError(402, 'payment_error', 'payment_not_succeeded');
    }
    if (intent.metadata.userId !== req.userId) {
      throw new ApiError(403, 'payment_error', 'user_mismatch');
    }

    const activeSince = new Date().toISOString();
    db.prepare(
      `UPDATE subscriptions SET status = 'active', active_since = ?
       WHERE stripe_payment_intent_id = ? AND user_id = ?`
    ).run(activeSince, paymentIntentId, req.userId);

    const amount = (intent.amount / 100).toFixed(2).replace('.', ',') + '€';
    db.prepare(
      `INSERT INTO payments (id, user_id, description, amount, status, stripe_payment_intent_id)
       VALUES (?, ?, ?, ?, 'succeeded', ?)`
    ).run(generateId('pay'), req.userId, intent.metadata.planId, amount, paymentIntentId);

    res.json({ success: true, activeSince });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

// GET /payment/history
router.get('/history', requireAuth, (req, res) => {
  const records = db
    .prepare('SELECT id, description, amount, status, created_at as date FROM payments WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId);
  res.json({ records });
});

module.exports = router;
