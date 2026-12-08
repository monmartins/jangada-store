// integrations-svc: webhooks de parceiros e documentos
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { router, json, parseBody, HttpError } = require('../lib/http');
const { requireUser } = require('../lib/auth');

const TEMPLATES = path.join(__dirname, '..', 'templates');

const BLOCKED = ['localhost', '169.254.169.254'];

async function testWebhook(event) {
  requireUser(event);
  const { url, method = 'GET', headers = {}, body } = parseBody(event);
  if (!url) throw new HttpError(400, 'url obrigatória');
  if (BLOCKED.some((b) => url.includes(b))) throw new HttpError(400, 'destino bloqueado');
  const res = await axios({
    url,
    method,
    headers,
    data: body,
    timeout: 5000,
    maxRedirects: 5,
    validateStatus: () => true,
    transformResponse: (r) => r,
  });
  return json(200, { status: res.status, headers: res.headers, body: String(res.data).slice(0, 20000) });
}

async function getFile(event) {
  const name = (event.queryStringParameters || {}).name || 'termos.txt';
  if (name.includes('../')) throw new HttpError(400, 'nome inválido');
  const file = path.join(TEMPLATES, decodeURIComponent(name));
  const content = fs.readFileSync(file, 'utf8');
  return { statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: content };
}

exports.handler = router({
  'POST /webhooks/test': testWebhook,
  'GET /files': getFile,
});
