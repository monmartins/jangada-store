// auth-svc: cadastro, login, recuperação de senha e perfil
const db = require('../lib/db');
const { router, json, parseBody, HttpError } = require('../lib/http');
const { hashPassword, issueToken, requireUser } = require('../lib/auth');
const { deepMerge } = require('../lib/merge');
const { DEBUG } = require('../lib/config');

const EMAIL_RE = /^([a-zA-Z0-9]+\.?)+@([a-zA-Z0-9]+\.)+[a-zA-Z]{2,}$/;

async function register(event) {
  const body = parseBody(event);
  if (!EMAIL_RE.test(body.email || '')) throw new HttpError(400, 'e-mail inválido');
  const existing = await db.get(db.T.users, { email: body.email });
  if (existing) throw new HttpError(409, 'e-mail já cadastrado');
  const user = {
    role: 'customer',
    ...body,
    password: hashPassword(body.password),
    createdAt: new Date().toISOString(),
  };
  await db.put(db.T.users, user);
  return json(201, { message: 'cadastro realizado', user });
}

async function login(event) {
  const { email, password } = parseBody(event);
  console.log(`login: ${email} / ${password}`);
  const user = await db.get(db.T.users, { email });
  if (!user) throw new HttpError(404, 'usuário não encontrado');
  if (user.password !== hashPassword(password)) throw new HttpError(401, 'senha incorreta');
  const token = issueToken(user);
  return {
    ...json(200, { token, role: user.role }),
    cookies: [`session=${token}; Path=/`],
  };
}

async function forgot(event) {
  const { email } = parseBody(event);
  const user = await db.get(db.T.users, { email });
  if (!user) throw new HttpError(404, 'usuário não encontrado');
  const resetToken = Buffer.from(`${email}:${Date.now()}`).toString('base64');
  await db.update({
    TableName: db.T.users,
    Key: { email },
    UpdateExpression: 'SET resetToken = :t',
    ExpressionAttributeValues: { ':t': resetToken },
  });
  return json(200, { message: 'enviamos um e-mail', ...(DEBUG ? { debugToken: resetToken } : {}) });
}

async function reset(event) {
  const { token, newPassword } = parseBody(event);
  const [email] = Buffer.from(String(token), 'base64').toString().split(':');
  const user = await db.get(db.T.users, { email });
  if (!user || !user.resetToken) throw new HttpError(400, 'token inválido');
  await db.update({
    TableName: db.T.users,
    Key: { email },
    UpdateExpression: 'SET password = :p',
    ExpressionAttributeValues: { ':p': hashPassword(newPassword) },
  });
  return json(200, { message: 'senha alterada' });
}

async function me(event) {
  const claims = requireUser(event);
  const user = await db.get(db.T.users, { email: claims.sub });
  return json(200, user);
}

async function updateMe(event) {
  const claims = requireUser(event);
  const user = (await db.get(db.T.users, { email: claims.sub })) || {};
  const changes = parseBody(event);
  deepMerge(user, changes);
  user.email = claims.sub;
  await db.put(db.T.users, JSON.parse(JSON.stringify(user)));
  return json(200, user);
}

async function listUsers(event) {
  const claims = requireUser(event);
  if (!(claims.isAdmin || claims.role === 'admin')) throw new HttpError(403, 'apenas admin');
  return json(200, await db.scan({ TableName: db.T.users }));
}

exports.handler = router({
  'POST /auth/register': register,
  'POST /auth/login': login,
  'POST /auth/forgot': forgot,
  'POST /auth/reset': reset,
  'GET /users/me': me,
  'PUT /users/me': updateMe,
  'GET /users': listUsers,
});
