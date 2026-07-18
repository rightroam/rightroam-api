const rateLimit = require('express-rate-limit');

// Rate limiting générique par IP sur toute l'API (protection basique
// anti-abus, en plus du verrouillage par compte ci-dessous).
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

// Verrouillage par COMPTE (email), pas seulement par IP : c'est la pièce
// qui manquait dans la v1, où seul le client "comptait" les tentatives —
// un attaquant appelant l'API directement n'était freiné par rien.
const db = require('../db/init');
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function checkLoginLockout(email) {
  const row = db.prepare('SELECT * FROM login_attempts WHERE email = ?').get(email);
  if (!row) return { locked: false };
  if (row.locked_until && new Date(row.locked_until) > new Date()) {
    return { locked: true };
  }
  return { locked: false };
}

function registerFailedLogin(email) {
  const row = db.prepare('SELECT * FROM login_attempts WHERE email = ?').get(email);
  const attempts = (row?.attempts ?? 0) + 1;
  const lockedUntil = attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null;
  db.prepare(
    `INSERT INTO login_attempts (email, attempts, locked_until) VALUES (?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET attempts = excluded.attempts, locked_until = excluded.locked_until`
  ).run(email, attempts, lockedUntil);
  return { locked: lockedUntil !== null };
}

function resetLoginAttempts(email) {
  db.prepare('DELETE FROM login_attempts WHERE email = ?').run(email);
}

module.exports = { globalLimiter, checkLoginLockout, registerFailedLogin, resetLoginAttempts };
