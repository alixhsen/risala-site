const jwt = require('jsonwebtoken');
const { query } = require('./db');

const SECRET = process.env.JWT_SECRET;
const COOKIE_NAME = 'risala_session';
const SESSION_HOURS = 12;
// Only sent over HTTPS in production, so the cookie never travels in plain HTTP.
const SECURE_COOKIE = process.env.NODE_ENV === 'production';

function signToken(user) {
  return jwt.sign({ sub: user.id }, SECRET, { expiresIn: `${SESSION_HOURS}h` });
}

// Reads one cookie from the Cookie header (no extra cookie-parser package needed).
function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

// httpOnly keeps the token away from page scripts; SameSite=Strict stops other
// sites from sending it along with their requests.
function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: SECURE_COOKIE,
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'strict', secure: SECURE_COOKIE, path: '/' });
}

// Every state-changing request must send this custom header. A cross-site form
// or link cannot set custom headers, so forged requests are refused.
function requireCsrfHeader(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'risala-admin') return res.status(403).json({ error: 'طلب غير مقبول' });
  next();
}

// Verifies the session cookie and re-reads the user, so a disabled account or a
// role change takes effect immediately instead of when the token expires.
async function requireAuth(req, res, next) {
  try {
    const token = readCookie(req, COOKIE_NAME);
    if (!token) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    const payload = jwt.verify(token, SECRET);
    const rows = await query(
      'SELECT id, username, display_name, role, permissions, password_changed_at FROM dbo.Users WHERE id = @id AND active = 1',
      { id: Number(payload.sub) }
    );
    if (!rows.length) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    const row = rows[0];
    // A password change ends every session signed in before it, so a stolen
    // cookie stops working as soon as the password is reset.
    const changedAt = row.password_changed_at ? Date.parse(`${row.password_changed_at.replace(' ', 'T')}Z`) / 1000 : 0;
    if (changedAt && payload.iat < Math.floor(changedAt)) {
      return res.status(401).json({ error: 'تم تغيير كلمة المرور، سجّل الدخول من جديد' });
    }
    let permissions = [];
    try { permissions = JSON.parse(row.permissions || '[]'); } catch { permissions = []; }
    if (!Array.isArray(permissions)) permissions = [];
    req.user = { id: row.id, username: row.username, display_name: row.display_name, role: row.role, permissions };
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' });
    }
    next(err);
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'هذه العملية للمدير فقط' });
  next();
}

// Gates a whole route prefix to the admin pages an editor has been granted
// (see Users.jsx's per-page picker). The admin role always passes; `keys` is
// usually one page, but a route shared by more than one page's UI (e.g. the
// team roster, read by both the team page and member reports) accepts any of
// the pages that legitimately use it.
function requireModule(keys) {
  const allowed = Array.isArray(keys) ? keys : [keys];
  return (req, res, next) => {
    if (req.user.role === 'admin') return next();
    if (allowed.some((k) => req.user.permissions.includes(k))) return next();
    return res.status(403).json({ error: 'ليست لديك صلاحية الوصول إلى هذه الصفحة' });
  };
}

// Like requireModule, but reading (GET) and changing data can be granted to
// different pages: e.g. the read-only inventory report may list items and
// usage, while only the inventory pages may change them.
function requireModuleRW(readKeys, writeKeys) {
  const write = requireModule(writeKeys);
  const read = requireModule([...new Set([...readKeys, ...writeKeys])]);
  return (req, res, next) => (['GET', 'HEAD'].includes(req.method) ? read : write)(req, res, next);
}

const hasModule = (user, keys) => user.role === 'admin' || keys.some((k) => user.permissions.includes(k));

module.exports = { signToken, setSessionCookie, clearSessionCookie, requireCsrfHeader, requireAuth, adminOnly, requireModule, requireModuleRW, hasModule };
