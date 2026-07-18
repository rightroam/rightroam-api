const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const db = require('../db/init');
const { generateId } = require('../services/idGenerator');
const { requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');
const { checkLoginLockout, registerFailedLogin, resetLoginAttempts } = require('../middleware/rateLimiter');

const router = express.Router();

const registerSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  nationality: z.string().min(1),
  language: z.string().min(2).max(2),
});

function signToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function toPublicUser(row) {
  return { id: row.id, firstName: row.first_name, lastName: row.last_name, email: row.email };
}

// POST /auth/register
router.post('/register', (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
    if (existing) throw new ApiError(409, 'email_error', 'email_taken');

    const id = generateId('user');
    const passwordHash = bcrypt.hashSync(data.password, 12);
    db.prepare(
      `INSERT INTO users (id, first_name, last_name, email, password_hash, nationality, language)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, data.firstName, data.lastName, data.email, passwordHash, data.nationality, data.language);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.status(201).json({ token: signToken(id), user: toPublicUser(user) });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'required_field', 'validation_error'));
    next(e);
  }
});

// POST /auth/login
router.post('/login', (req, res, next) => {
  try {
    const { email, password } = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .parse(req.body);

    const { locked } = checkLoginLockout(email);
    if (locked) throw new ApiError(429, 'too_many_attempts', 'locked');

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const passwordOk = user && bcrypt.compareSync(password, user.password_hash);

    if (!passwordOk) {
      const { locked: justLocked } = registerFailedLogin(email);
      throw new ApiError(401, justLocked ? 'too_many_attempts' : 'wrong_password', 'invalid_credentials');
    }

    resetLoginAttempts(email);
    res.json({ token: signToken(user.id), user: toPublicUser(user) });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'email_error', 'validation_error'));
    next(e);
  }
});

// POST /auth/change-password
router.post('/change-password', requireAuth, (req, res, next) => {
  try {
    const { currentPassword, newPassword } = z
      .object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) })
      .parse(req.body);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      throw new ApiError(401, 'wrong_password', 'invalid_credentials');
    }
    const newHash = bcrypt.hashSync(newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.userId);
    res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return next(new ApiError(400, 'password_short', 'validation_error'));
    next(e);
  }
});

// DELETE /auth/account
router.delete('/account', requireAuth, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.userId);
  res.json({ success: true });
});

module.exports = router;
