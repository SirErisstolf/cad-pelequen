// Simple admin gate: one shared keyword. Entering it on /login.html sets a
// cookie for 30 days. Admin pages and every change to the data require it.
// The keyword can be changed with the ADMIN_KEY environment variable.
// (Node 10 compatible: no cookie-parser dependency.)
const crypto = require('crypto');

const ADMIN_KEY = process.env.ADMIN_KEY || 'laisla';
const COOKIE = 'cad_admin';
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
// The cookie holds a hash of the keyword, not the keyword; changing the
// keyword logs everyone out
const TOKEN = crypto.createHash('sha256').update(`cad-pelequen:${ADMIN_KEY}`).digest('hex');

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  const parts = header.split(';');
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf('=');
    if (eq > -1 && parts[i].slice(0, eq).trim() === name) {
      return decodeURIComponent(parts[i].slice(eq + 1).trim());
    }
  }
  return '';
}

// `npm run local` sets ADMIN_OPEN=1 so the admin opens without the keyword
// while testing on this computer. The live server runs `npm start` (or
// server/index.js directly) without it, so the gate is always on there.
const OPEN = process.env.ADMIN_OPEN === '1';

function isAdmin(req) {
  if (OPEN) return true;
  const value = readCookie(req, COOKIE);
  return value.length === TOKEN.length &&
    crypto.timingSafeEqual(Buffer.from(value), Buffer.from(TOKEN));
}

// Only same-site paths, so the login can't redirect elsewhere
function safeNext(next) {
  return typeof next === 'string' && /^\/(?!\/)/.test(next) ? next : '/admin';
}

// Pages: send to the login page, coming back here afterwards
function requirePage(req, res, next) {
  if (isAdmin(req)) return next();
  res.redirect(`/login.html?next=${encodeURIComponent(req.originalUrl)}`);
}

// API: 401 for changes (anything but GET), and for the GETs that expose
// admin-only data
function requireApi(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: 'Ingrese la palabra clave de administración', login: true });
}

function writesNeedAdmin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  return requireApi(req, res, next);
}

function login(req, res) {
  const key = String((req.body && req.body.key) || '').trim();
  const ok = key.length === ADMIN_KEY.length &&
    crypto.timingSafeEqual(Buffer.from(key), Buffer.from(ADMIN_KEY));
  if (!ok) {
    return res.status(401).json({ error: 'Palabra clave incorrecta' });
  }
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie',
    `${COOKIE}=${TOKEN}; Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
  res.json({ ok: true, next: safeNext(req.body && req.body.next) });
}

function logout(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  res.redirect('/');
}

module.exports = { OPEN, isAdmin, requirePage, requireApi, writesNeedAdmin, login, logout };
