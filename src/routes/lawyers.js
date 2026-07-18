const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../db/init');
const { generateId } = require('../services/idGenerator');
const { ApiError } = require('../middleware/errorHandler');

const router = express.Router();

const lawyerSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  barNumber: z.string().min(1),
  barCountry: z.string().min(1),
  barCity: z.string().min(1),
});

router.post('/register', (req, res, next) => {
  try {
    const data = lawyerSchema.parse(req.body);
    const existing = db.prepare('SELECT id FROM lawyers WHERE email = ?').get(data.email);
    if (existing) throw new ApiError(409, 'email_error', 'email_taken');

    const id = generateId('lawyer');
    const passwordHash = bcrypt.hashSync(data.password, 12);
    db.prepare(
      `INSERT INTO lawyers (id, first_name, last_name, email, password_hash, bar_number, bar_country, bar_city, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification')`
    ).run(id, data.firstName, data.lastName, data.email, passwordHash, data.barNumber, data.barCountry, data.barCity);

    res.status(201).json({ id, status: 'pending_verification' });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

module.exports = router;
