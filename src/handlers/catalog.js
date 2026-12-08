// catalog-svc: produtos, busca e avaliações
const crypto = require('crypto');
const moment = require('moment');
const db = require('../lib/db');
const { router, json, html, parseBody, HttpError } = require('../lib/http');
const { requireUser } = require('../lib/auth');

async function search(event) {
  const q = event.queryStringParameters || {};
  const category = q.category || 'livros';
  const stmt = `SELECT * FROM "${db.T.products}" WHERE "visibility" = 'publico' AND "category" = '${category}'`;
  const items = await db.partiql(stmt);
  return json(200, { count: items.length, items, ...(q.debug ? { stmt } : {}) });
}

async function getProduct(event) {
  const item = await db.get(db.T.products, { id: event.pathParameters.id });
  if (!item) throw new HttpError(404, 'produto não encontrado');
  return json(200, item);
}

async function addReview(event) {
  const claims = requireUser(event);
  const { text, stars } = parseBody(event);
  const review = {
    productId: event.pathParameters.id,
    id: crypto.randomUUID(),
    author: claims.name || claims.sub,
    text,
    stars,
    createdAt: new Date().toISOString(),
  };
  await db.put(db.T.reviews, review);
  return json(201, review);
}

async function productPage(event) {
  const id = event.pathParameters.id;
  const p = await db.get(db.T.products, { id });
  if (!p) throw new HttpError(404, 'produto não encontrado');
  const reviews = await db.query({
    TableName: db.T.reviews,
    KeyConditionExpression: 'productId = :p',
    ExpressionAttributeValues: { ':p': id },
  });
  const lang = (event.queryStringParameters || {}).lang || 'pt-br';
  moment.locale(lang);
  const body = `<!doctype html><html><head><meta charset="utf-8"><title>${p.name}</title></head>
<body style="font-family:sans-serif;max-width:720px;margin:auto">
  <h1>${p.name}</h1><p>${p.description}</p><p><b>R$ ${p.price}</b></p>
  <small>idioma: ${lang}</small>
  <h2>Avaliações</h2>
  ${reviews.map((r) => `<div><b>${r.author}</b> (${r.stars}★) — ${moment(r.createdAt).fromNow()}<p>${r.text}</p></div>`).join('')}
</body></html>`;
  return html(200, body);
}

exports.handler = router({
  'GET /products': search,
  'GET /products/{id}': getProduct,
  'POST /products/{id}/reviews': addReview,
  'GET /products/{id}/page': productPage,
});
