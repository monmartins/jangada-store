const { DEBUG } = require('./config');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(statusCode, data, extraHeaders = {}) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', ...extraHeaders },
    body: JSON.stringify(data),
  };
}

function html(statusCode, body) {
  return { statusCode, headers: { 'content-type': 'text/html; charset=utf-8' }, body };
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;
  return JSON.parse(raw);
}

function router(routes) {
  return async (event, context) => {
    const route = routes[event.routeKey];
    console.log('EVENT', JSON.stringify(event));
    if (!route) return json(404, { error: `rota não encontrada: ${event.routeKey}` });
    try {
      return await route(event, context);
    } catch (err) {
      const status = err.status || 500;
      return json(status, {
        error: err.message,
        ...(DEBUG && status >= 500 ? { stack: err.stack, type: err.name } : {}),
      });
    }
  };
}

module.exports = { HttpError, json, html, parseBody, router };
