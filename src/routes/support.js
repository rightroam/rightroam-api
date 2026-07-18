const express = require('express');
const { z } = require('zod');
const db = require('../db/init');
const { generateId } = require('../services/idGenerator');
const { requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');

const router = express.Router();

// POST /support/messages
// NOTE : ici le message est simplement enregistré et mis en file d'attente
// pour un avocat/agent humain (à brancher sur votre outil de support réel :
// Zendesk, Intercom, une queue interne...). Le client affiche une erreur
// explicite si cet appel échoue, il n'invente plus de réponse.
router.post('/messages', requireAuth, (req, res, next) => {
  try {
    const { text } = z.object({ text: z.string().min(1) }).parse(req.body);
    const id = generateId('msg');
    db.prepare('INSERT INTO support_messages (id, user_id, text) VALUES (?, ?, ?)').run(id, req.userId, text);
    res.status(201).json({ id });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

router.post('/contact', requireAuth, (req, res, next) => {
  try {
    const { message } = z.object({ message: z.string().min(1) }).parse(req.body);
    const id = generateId('contact');
    db.prepare('INSERT INTO support_messages (id, user_id, text) VALUES (?, ?, ?)').run(id, req.userId, message);
    res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

router.post('/rate', requireAuth, (req, res, next) => {
  try {
    const { caseId, stars, comment } = z
      .object({ caseId: z.string(), stars: z.number().int().min(1).max(5), comment: z.string().optional() })
      .parse(req.body);

    const legalCase = db.prepare('SELECT * FROM legal_cases WHERE id = ? AND user_id = ?').get(caseId, req.userId);
    if (!legalCase) throw new ApiError(404, 'network_error', 'case_not_found');

    db.prepare('INSERT INTO ratings (id, case_id, user_id, stars, comment) VALUES (?, ?, ?, ?, ?)').run(
      generateId('rating'), caseId, req.userId, stars, comment ?? ''
    );
    res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

module.exports = router;
