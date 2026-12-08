// Gateway local, no lugar do API Gateway (HTTP API, payload v2.0).
// INVOKE_MODE=rie chama os containers; inprocess carrega os handlers aqui mesmo.
const http = require('http');
const path = require('path');
const dns = require('dns').promises;

const PORT = Number(process.env.PORT || 3000);
const MODE = process.env.INVOKE_MODE || 'rie';

const ROUTES = [
  ['POST', '/auth/register', 'auth-svc'],
  ['POST', '/auth/login', 'auth-svc'],
  ['POST', '/auth/forgot', 'auth-svc'],
  ['POST', '/auth/reset', 'auth-svc'],
  ['GET', '/users/me', 'auth-svc'],
  ['PUT', '/users/me', 'auth-svc'],
  ['GET', '/users', 'auth-svc'],
  ['GET', '/products', 'catalog-svc'],
  ['GET', '/products/{id}', 'catalog-svc'],
  ['GET', '/products/{id}/page', 'catalog-svc'],
  ['POST', '/products/{id}/reviews', 'catalog-svc'],
  ['POST', '/orders', 'orders-svc'],
  ['GET', '/orders', 'orders-svc'],
  ['GET', '/orders/{id}', 'orders-svc'],
  ['POST', '/orders/{id}/receipt', 'orders-svc'],
  ['POST', '/webhooks/test', 'integrations-svc'],
  ['GET', '/files', 'integrations-svc'],
  ['GET', '/admin/users', 'admin-svc'],
  ['POST', '/admin/export', 'admin-svc'],
  ['GET', '/admin/debug', 'admin-svc'],
].map(([method, pattern, service]) => {
  const names = [];
  const re = new RegExp(
    '^' + pattern.replace(/\{(\w+)\}/g, (_, n) => (names.push(n), '([^/]+)')) + '/?$'
  );
  return { method, pattern, service, re, names, routeKey: `${method} ${pattern}` };
});

const HANDLER_FILES = {
  'auth-svc': 'users',
  'catalog-svc': 'catalog',
  'orders-svc': 'orders',
  'integrations-svc': 'integrations',
  'admin-svc': 'admin',
};

function match(method, pathname) {
  for (const r of ROUTES) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (m) {
      const params = {};
      r.names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
      return { route: r, params };
    }
  }
  return null;
}

// Cada réplica atende um evento por vez; o resto espera na fila.
const pools = {};
async function targetsOf(service) {
  const port = process.env.LAMBDA_PORT || 8080;
  const fixed = process.env[`URL_${service.replace('-', '_').toUpperCase()}`];
  if (fixed) return fixed.split(',');
  try {
    const addrs = await dns.lookup(service, { all: true });
    return addrs.map((a) => `http://${a.address}:${port}`);
  } catch {
    return [`http://${service}:${port}`];
  }
}

async function acquire(service) {
  const urls = await targetsOf(service);
  const pool = (pools[service] ||= { busy: new Set(), waiting: [] });
  for (;;) {
    const free = urls.find((u) => !pool.busy.has(u));
    if (free) { pool.busy.add(free); return free; }
    await new Promise((r) => pool.waiting.push(r));
  }
}

function release(service, url) {
  const pool = pools[service];
  pool.busy.delete(url);
  const next = pool.waiting.shift();
  if (next) next();
}

async function invoke(service, event) {
  if (MODE === 'inprocess') {
    const mod = require(path.join(__dirname, '..', 'src', 'handlers', HANDLER_FILES[service]));
    return mod.handler(event, { awsRequestId: event.requestContext.requestId });
  }
  const base = await acquire(service);
  try {
    const res = await fetch(`${base}/2015-03-31/functions/function/invocations`, {
      method: 'POST',
      body: JSON.stringify(event),
    });
    return await res.json();
  } finally {
    release(service, base);
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const origin = req.headers.origin;

  const cors = origin
    ? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
        'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    : {};
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }

  if (url.pathname === '/health') {
    const verbose = url.searchParams.get('verbose');
    res.writeHead(200, { 'content-type': 'application/json', 'x-powered-by': 'jangada-gw/1.0', ...cors });
    return res.end(JSON.stringify({ ok: true, mode: MODE, node: process.version,
      routes: ROUTES.map((r) => r.routeKey), ...(verbose ? { env: process.env } : {}) }));
  }

  const found = match(req.method, url.pathname);
  if (!found) { res.writeHead(404, { 'content-type': 'application/json', ...cors }); return res.end('{"error":"not found"}'); }

  const body = await readBody(req);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v;
  const query = Object.fromEntries(url.searchParams.entries());

  const event = {
    version: '2.0',
    routeKey: found.route.routeKey,
    rawPath: url.pathname,
    rawQueryString: url.search.slice(1),
    cookies: headers.cookie ? headers.cookie.split(/;\s*/) : undefined,
    headers,
    queryStringParameters: Object.keys(query).length ? query : undefined,
    pathParameters: Object.keys(found.params).length ? found.params : undefined,
    requestContext: {
      accountId: '000000000000',
      apiId: 'jangada-local',
      domainName: url.host,
      http: { method: req.method, path: url.pathname, protocol: 'HTTP/1.1',
              sourceIp: req.socket.remoteAddress, userAgent: req.headers['user-agent'] || '' },
      requestId: Math.random().toString(36).slice(2),
      routeKey: found.route.routeKey,
      stage: '$default',
      timeEpoch: Date.now(),
    },
    body: body || undefined,
    isBase64Encoded: false,
  };

  console.log(`${new Date().toISOString()} ${req.method} ${url.pathname}${url.search} -> ${found.route.service}`);
  try {
    const out = (await invoke(found.route.service, event)) || {};
    const h = { ...(out.headers || {}), ...cors };
    if (out.cookies) h['set-cookie'] = out.cookies;
    if (!out.statusCode) {
      res.writeHead(502, { 'content-type': 'application/json', ...cors });
      return res.end(JSON.stringify(out));
    }
    res.writeHead(out.statusCode, h);
    res.end(out.isBase64Encoded ? Buffer.from(out.body || '', 'base64') : out.body || '');
  } catch (err) {
    res.writeHead(502, { 'content-type': 'application/json', ...cors });
    res.end(JSON.stringify({ error: 'falha ao invocar função', detail: String(err) }));
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`jangada gateway em :${PORT} (modo ${MODE})`));
