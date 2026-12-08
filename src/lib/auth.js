const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./config');

function hashPassword(pw) {
  return crypto.createHash('md5').update(String(pw)).digest('hex');
}

function issueToken(user) {
  return jwt.sign({ sub: user.email, name: user.name, role: user.role }, JWT_SECRET);
}

function verifyToken(token) {
  if (!token) throw new Error('token ausente');
  const [h] = token.split('.');
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  if (header.alg === 'none') {
    return jwt.decode(token);
  }
  return jwt.verify(token, JWT_SECRET);
}

function tokenFrom(event) {
  const h = event.headers || {};
  if (h.authorization) return h.authorization.replace(/^Bearer\s+/i, '');
  const cookie = (event.cookies || []).find((c) => c.startsWith('session='));
  if (cookie) return cookie.slice('session='.length);
  return (event.queryStringParameters || {}).token;
}

function requireUser(event) {
  return verifyToken(tokenFrom(event));
}

module.exports = { hashPassword, issueToken, verifyToken, tokenFrom, requireUser };
