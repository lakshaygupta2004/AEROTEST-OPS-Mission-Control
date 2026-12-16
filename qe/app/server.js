import http from 'node:http';
import { readFile } from 'node:fs/promises';

const environment = process.env.QE_ENV || 'local';
if (!['local', 'staging'].includes(environment)) throw new Error('QE_ENV must be local or staging');
const port = environment === 'staging' ? 4191 : 4190;
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/client.js', ['client.js', 'text/javascript; charset=utf-8']],
  ['/products.js', ['products.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://127.0.0.1:${port}`).pathname;
  const asset = files.get(pathname);
  if (request.method !== 'GET' || !asset) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL(asset[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': asset[1],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    }).end(body);
  } catch {
    response.writeHead(500).end('Synthetic app asset unavailable');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Synthetic shop: http://127.0.0.1:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
