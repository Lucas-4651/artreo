'use strict';

const crypto = require('node:crypto');
const { q } = require('./db');
const { hashToken } = require('./util');

const SESSION_COOKIE = 'artreo_sid';
const SESSION_DAYS = 30;

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
};

const verifyPassword = (password, stored = '') => {
  const [algo, salt, key] = String(stored).split('$');
  if (algo !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};

const createSession = async (userId) => {
  const token = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await q.run(
    `INSERT INTO sessions (token, user_id, csrf, expires_at)
     VALUES (?, ?, ?, ?)`,
    hashToken(token),
    userId,
    csrf,
    expiresAt,
  );
  return { token, csrf };
};

const getSessionUser = async (token) => {
  if (!token) return null;
  return q.get(
    `SELECT s.token AS session_token, s.csrf, s.expires_at,
            u.id, u.name, u.email, u.role, u.status, u.avatar, u.cover,
            u.bio, u.bio_mg, u.city, u.phone, u.website, u.instagram,
            u.facebook, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > NOW() AND u.status = 'active'`,
    hashToken(token),
  );
};

const destroySession = async (token) => {
  if (!token) return;
  await q.run('DELETE FROM sessions WHERE token = ?', hashToken(token));
};

const destroyUserSessions = async (userId, keepToken) => {
  if (keepToken) {
    await q.run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', userId, hashToken(keepToken));
  } else {
    await q.run('DELETE FROM sessions WHERE user_id = ?', userId);
  }
};

const cookieOptions = (req, maxAgeMs) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: req.secure || req.get('x-forwarded-proto') === 'https',
  path: '/',
  maxAge: maxAgeMs,
});

const setSessionCookie = (req, res, token) => {
  res.cookie(SESSION_COOKIE, token, cookieOptions(req, SESSION_DAYS * 24 * 3600 * 1000));
};

const clearSessionCookie = (req, res) => {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(req, 0), maxAge: undefined });
};

const cleanupSessions = async () => {
  await q.run('DELETE FROM sessions WHERE expires_at <= NOW()');
};

module.exports = {
  SESSION_COOKIE,
  SESSION_DAYS,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  destroyUserSessions,
  setSessionCookie,
  clearSessionCookie,
  cleanupSessions,
};
