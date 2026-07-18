const express = require('express');
const { z } = require('zod');
const db = require('../db/init');
const { generateId } = require('../services/idGenerator');
const { requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');

const router = express.Router();

const tripSchema = z
  .object({
    countryCode: z.string().length(2),
    countryName: z.string().min(1),
    city: z.string().min(1),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), { message: 'invalid_date_range' });

router.post('/', requireAuth, (req, res, next) => {
  try {
    const data = tripSchema.parse(req.body);
    const id = generateId('trip');
    db.prepare(
      `INSERT INTO trips (id, user_id, country_code, country_name, city, start_date, end_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming')`
    ).run(id, req.userId, data.countryCode, data.countryName, data.city, data.startDate, data.endDate);
    res.status(201).json({ id });
  } catch (e) {
    if (e instanceof z.ZodError) {
      const message = e.errors[0]?.message === 'invalid_date_range' ? 'invalid_date_range' : 'required_field';
      return next(new ApiError(400, message, 'validation_error'));
    }
    next(e);
  }
});

router.get('/', requireAuth, (req, res) => {
  const trips = db
    .prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY start_date DESC')
    .all(req.userId);
  res.json({ trips });
});

module.exports = router;
