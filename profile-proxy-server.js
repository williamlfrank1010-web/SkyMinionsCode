'use strict';
const http = require('node:http');
const { handle } = require('./core/proxy.js');

const port = Number(process.env.PORT || 3000);
const secret = String(process.env.PROFILE_PROXY_SECRET || '');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method !== 'GET') { res.writeHead(405, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'method_not_allowed' })); }
  if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true })); }
  if (url.pathname !== '/api/hypixel/profiles') { res.writeHead(404, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'not_found' })); }
  if (!secret || req.headers['x-skyminions-proxy-token'] !== secret) { res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ error: 'unauthorized', message: 'Profile proxy authentication failed.' })); }
  const result = await handle(url.pathname, url.searchParams, process.env);
  res.writeHead(result.status, result.headers);
  res.end(result.body);
});

server.listen(port, '0.0.0.0', () => console.log(`SkyMinions profile proxy listening on ${port}`));
