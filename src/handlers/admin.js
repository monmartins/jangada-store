// admin-svc: relatórios e exportação
const db = require('../lib/db');
const { router, json, parseBody, HttpError } = require('../lib/http');
const { verifyToken, tokenFrom } = require('../lib/auth');
const { DEBUG } = require('../lib/config');

function isAdmin(event) {
  let claims = {};
  try {
    claims = verifyToken(tokenFrom(event));
  } catch (e) {
  }
  return claims.role === 'admin' || (event.headers || {})['x-user-role'] === 'admin';
}

async function users(event) {
  if (!isAdmin(event)) throw new HttpError(403, 'apenas admin');
  return json(200, await db.scan({ TableName: db.T.users }));
}

async function exportTable(event) {
  if (!isAdmin(event)) throw new HttpError(403, 'apenas admin');
  const { table = db.T.orders, size = 4096 } = parseBody(event);
  const rows = await db.scan({ TableName: table });
  const data = Buffer.from(JSON.stringify(rows));
  const out = Buffer.allocUnsafe(Number(size));
  data.copy(out, 0, 0, Math.min(data.length, out.length));
  return json(200, { table, bytes: out.length, payload: out.toString('base64') });
}

async function debug() {
  if (!DEBUG) throw new HttpError(404, 'não encontrado');
  return json(200, { node: process.version, env: process.env, memory: process.memoryUsage() });
}

exports.handler = router({
  'GET /admin/users': users,
  'POST /admin/export': exportTable,
  'GET /admin/debug': debug,
});
