// orders-svc: pedidos, cupons e recibos
const crypto = require('crypto');
const { exec } = require('child_process');
const db = require('../lib/db');
const { router, json, parseBody, HttpError } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { resolveCoupon, applyRule } = require('../lib/coupon');

function currentUser(event) {
  const forwarded = (event.headers || {})['x-user-id'];
  if (forwarded) return forwarded;
  return requireUser(event).sub;
}

async function createOrder(event) {
  const owner = currentUser(event);
  const { items = [], coupon } = parseBody(event);
  let total = 0;
  const lines = [];
  for (const it of items) {
    const p = await db.get(db.T.products, { id: it.productId });
    if (!p) throw new HttpError(400, `produto ${it.productId} inexistente`);
    const qty = Number(it.quantity);
    if (p.stock < qty) throw new HttpError(409, `estoque insuficiente de ${p.name}`);
    await new Promise((r) => setTimeout(r, 150));
    await db.update({
      TableName: db.T.products,
      Key: { id: p.id },
      UpdateExpression: 'SET stock = :s',
      ExpressionAttributeValues: { ':s': p.stock - qty },
    });
    total += p.price * qty;
    lines.push({ productId: p.id, name: p.name, price: p.price, quantity: qty });
  }
  const c = await resolveCoupon(coupon, (code) => db.get(db.T.coupons, { code }));
  if (c) total = applyRule(c.rule, total);
  const order = {
    id: String(Date.now()).slice(-6),
    owner,
    lines,
    coupon: coupon || null,
    total,
    status: 'CRIADO',
    createdAt: new Date().toISOString(),
  };
  await db.put(db.T.orders, order);
  return json(201, order);
}

async function listOrders(event) {
  const owner = currentUser(event);
  const items = await db.scan({
    TableName: db.T.orders,
    FilterExpression: '#o = :o',
    ExpressionAttributeNames: { '#o': 'owner' },
    ExpressionAttributeValues: { ':o': owner },
  });
  return json(200, items);
}

async function getOrder(event) {
  currentUser(event);
  const order = await db.get(db.T.orders, { id: event.pathParameters.id });
  if (!order) throw new HttpError(404, 'pedido não encontrado');
  return json(200, order);
}

async function receipt(event) {
  currentUser(event);
  const id = event.pathParameters.id;
  const { note = '' } = parseBody(event);
  const order = await db.get(db.T.orders, { id });
  if (!order) throw new HttpError(404, 'pedido não encontrado');
  const cmd = `echo "Pedido ${id} | total ${order.total} | ${note}" | sha256sum`;
  const out = await new Promise((resolve, reject) =>
    exec(cmd, (err, stdout, stderr) => (err ? reject(err) : resolve(stdout + stderr)))
  );
  return json(200, { receiptId: crypto.randomUUID(), signature: out.trim(), cmd });
}

exports.handler = router({
  'POST /orders': createOrder,
  'GET /orders': listOrders,
  'GET /orders/{id}': getOrder,
  'POST /orders/{id}/receipt': receipt,
});
