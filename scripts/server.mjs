import { fetchQuote } from './yahoo-quote.mjs';
import { createServer } from 'node:http';
import { openStockStream } from './stock-stream.mjs';

const port = Number(process.env.MARKETDESK_QUOTE_PORT ?? 4174);
const cache = new Map();
const key = process.env.MASSIVE_API_KEY?.trim();
const subscribe = key ? openStockStream({ key }) : undefined;
let streams = 0;

async function getQuote(symbol) {
  const existing = cache.get(symbol);
  if (existing && existing.expires > Date.now()) return existing.request;
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  const request = fetchQuote(symbol).catch((error) => {
    cache.delete(symbol);
    throw error;
  });
  cache.set(symbol, { request, expires: Date.now() + 15000 });
  return request;
}

const server = createServer(async (request, response) => {
  function send(status, payload) {
    response.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(JSON.stringify(payload));
  }
  const url = new URL(request.url, 'http://127.0.0.1');
  if (url.pathname === '/api/stock-stream' && request.headers.origin) {
    const origin = request.headers.origin;
    const trusted =
      origin === 'https://jcexe22.github.io' || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
    if (!trusted) return send(403, { error: 'Origin not allowed' });
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET');
      if (request.headers['access-control-request-private-network'] === 'true') {
        response.setHeader('Access-Control-Allow-Private-Network', 'true');
      }
      response.writeHead(204).end();
      return;
    }
  }
  if (request.method !== 'GET' || !['/api/quote', '/api/stock-stream'].includes(url.pathname)) {
    return send(404, { error: 'Route unavailable' });
  }
  const symbol = url.searchParams.get('symbol')?.trim().toUpperCase();
  const symbols = [...new Set(symbol?.split(',') ?? [])];
  if (
    !symbols.length ||
    symbols.length > (url.pathname === '/api/quote' ? 1 : 50) ||
    symbols.some((item) => !/^[A-Z0-9][A-Z0-9.-]{0,15}$/.test(item))
  ) {
    return send(400, { error: 'Invalid ticker list' });
  }
  if (url.pathname === '/api/stock-stream') {
    if (streams >= 16) return send(429, { error: 'Too many local streams' });
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
    });
    const emit = (event, payload) => {
      if (response.writableLength > 65536) return response.destroy();
      response.write('event: ' + event + '\ndata: ' + JSON.stringify(payload) + '\n\n');
    };
    if (!subscribe) {
      emit('feed', {
        message: 'Set MASSIVE_API_KEY in .env.local and restart the quote server.',
        closed: true,
      });
      response.end();
      return;
    }
    streams++;
    const subscriptions = symbols.map((item) => subscribe(item, emit));
    const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
    response.on('close', () => {
      clearInterval(heartbeat);
      streams--;
      for (const unsubscribe of subscriptions) unsubscribe();
    });
    return;
  }
  try {
    send(200, await getQuote(symbol));
  } catch (error) {
    send(503, { error: error.message });
  }
});

server.listen(port, '127.0.0.1', () =>
  console.log('Stock quote server listening on http://127.0.0.1:' + port),
);
