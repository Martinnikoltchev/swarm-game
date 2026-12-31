#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const WEB_ROOT = import.meta.dirname;
const PORT = Number.parseInt(process.env.PORT ?? '4173', 10);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const rawUrl = (req.url ?? '/').split('?')[0];
  const relPath = rawUrl === '/' ? '/index.html' : rawUrl;
  const resolved = path.normalize(path.join(WEB_ROOT, relPath));
  if (!resolved.startsWith(WEB_ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(resolved, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolved);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[web] SUNGLAZE v0.1 runner listening at http://127.0.0.1:${PORT}/`);
});
