// Static server for the production build (out/pages) that sends the same Content-Security-Policy the
// Cloudflare Pages site ships in _headers, so tests catch CSP violations before deploy.
// Usage: node app/tests/serve.mjs [root=out/pages] [port=4321]   (gzip when the client accepts it)
import { createServer } from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createGzip } from 'node:zlib';

export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests";

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml)|image\/svg)/;

/** start a server; resolves to { url, close(), stats } (stats = bytes sent per path) */
export function startServer({ root = 'out/pages', port = 0, gzip = true, csp = CSP } = {}) {
  const base = resolve(root);
  const stats = new Map();
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://x');
      let p = decodeURIComponent(u.pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(base, p));
      if (file !== base && !file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
      let st;
      try { st = await fs.stat(file); } catch { st = null; }
      if (!st || !st.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'content-security-policy': csp }).end('not found');
        return;
      }
      const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
      const headers = {
        'content-type': type, 'content-security-policy': csp, 'x-content-type-options': 'nosniff',
        'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      };
      const gz = gzip && COMPRESSIBLE.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
      if (gz) headers['content-encoding'] = 'gzip';
      else headers['content-length'] = st.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      let sent = 0;
      const src = createReadStream(file);
      const out = gz ? src.pipe(createGzip({ level: 6 })) : src;
      out.on('data', (c) => { sent += c.length; });
      out.on('end', () => stats.set(p, sent));
      out.pipe(res);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => {
    const { port: pt } = server.address();
    ok({ url: `http://127.0.0.1:${pt}/`, stats, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) });
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const s = await startServer({ root: process.argv[2] || 'out/pages', port: +(process.argv[3] || 4321) });
  console.log(`serving ${resolve(process.argv[2] || 'out/pages')} at ${s.url} (CSP + gzip)`);
}
