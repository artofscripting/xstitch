'use strict';
/*
 * Tiny zero-dependency dev server.
 *   npm start                                      -> http://127.0.0.1:3000
 *   node server.js --port 8080                     -> custom port
 *   node server.js --host 0.0.0.0 --port 3300      -> reachable from the network
 * The HOST and PORT environment variables work too; the flags win.
 *
 * Serves src/ as static files, plus GET /standalone.html which bundles the
 * whole app into one file on the fly (same code as `npm run build:html`).
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildStandalone } = require('./scripts/build-html');

/** Value of `--name value` or `--name=value` on the command line. */
function flag(name) {
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--' + name) return process.argv[i + 1];
    if (a.startsWith('--' + name + '=')) return a.slice(name.length + 3);
  }
  return undefined;
}

const SRC = path.join(__dirname, 'src');
const HOST = flag('host') || process.env.HOST || '127.0.0.1';
const CHOSEN_PORT = flag('port') || process.env.PORT || undefined;
const FIRST_PORT = CHOSEN_PORT === undefined ? 3000 : Number(CHOSEN_PORT);
if (!Number.isInteger(FIRST_PORT) || FIRST_PORT < 1 || FIRST_PORT > 65535) {
  console.error('Invalid port: ' + CHOSEN_PORT);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function send(req, res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'Method not allowed');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    return send(req, res, 400, 'Bad request');
  }

  if (pathname === '/standalone.html') {
    try {
      return send(req, res, 200, buildStandalone(), MIME['.html']);
    } catch (e) {
      return send(req, res, 500, 'Standalone build failed: ' + e.message);
    }
  }

  if (pathname === '/') pathname = '/index.html';
  const file = path.normalize(path.join(SRC, pathname));
  if (!file.startsWith(SRC + path.sep)) return send(req, res, 403, 'Forbidden');

  fs.readFile(file, (err, data) => {
    if (err) return send(req, res, 404, 'Not found');
    send(req, res, 200, data, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
});

/** This machine's IPv4 addresses on its networks (for the "open it from another device" hint). */
function lanAddresses() {
  const found = [];
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach((name) => (nets[name] || []).forEach((n) => {
    if ((n.family === 'IPv4' || n.family === 4) && !n.internal) found.push(n.address);
  }));
  return found;
}

function listen(port, attemptsLeft) {
  const onError = (err) => {
    server.off('listening', onListening);
    // Only hunt for a free port when none was asked for explicitly.
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0 && CHOSEN_PORT === undefined) {
      console.log('Port ' + port + ' is busy, trying ' + (port + 1) + '...');
      return listen(port + 1, attemptsLeft - 1);
    }
    console.error(err.code === 'EADDRINUSE' ? 'Port ' + port + ' is already in use.' : err.message);
    process.exit(1);
  };
  const onListening = () => {
    server.off('error', onError);
    const everywhere = HOST === '0.0.0.0' || HOST === '::';
    const shown = everywhere ? 'localhost' : HOST.includes(':') ? '[' + HOST + ']' : HOST;
    console.log('XStitch is running at http://' + shown + ':' + port);
    if (everywhere) lanAddresses().forEach((ip) => console.log('  on your network:   http://' + ip + ':' + port));
    console.log('Single-file build:  npm run build:html   (or open /standalone.html)');
  };
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(port, HOST);
}

listen(FIRST_PORT, 10);
