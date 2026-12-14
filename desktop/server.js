// Pay Up! LAN host: serves the game, keeps the tables, pushes every change to
// every player, and announces itself on the network so others can find it.
// Runs inside the Electron app when you host, or on its own: `node server.js`.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const dgram = require('dgram');
const { WebSocketServer } = require('ws');
const { createTable } = require('./game/table');

const PORT = +process.env.PAYUP_PORT || 47820;  // game: HTTP + WebSocket
const BEACON_PORT = 47821;   // discovery: UDP broadcast
const GAME_DIR = path.join(__dirname, 'game');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const ip = a.address.split('.').map(Number), mask = a.netmask.split('.').map(Number);
      out.push({ address: a.address, broadcast: ip.map((b, i) => (b & mask[i]) | (~mask[i] & 255)).join('.') });
    }
  }
  return out;
}

function startServer({ dataFile, hostName = os.hostname().replace(/\.local$/, ''), port = PORT, log = console.log } = {}) {
  // ---- tables: the same rows the game kept in Zoink's "Games" database ----
  let db = { rows: [] };
  if (dataFile) { try { db = JSON.parse(fs.readFileSync(dataFile, 'utf8')); } catch { /* first run */ } }
  let saveTimer = null;
  const save = () => {
    if (!dataFile) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      fs.writeFileSync(dataFile + '.tmp', JSON.stringify(db));
      fs.renameSync(dataFile + '.tmp', dataFile);
    }, 200);
  };
  const table = createTable({ db, save, log, hostName });

  // ---- HTTP: the game's files ----
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(GAME_DIR, p));
    if (!file.startsWith(GAME_DIR + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(buf);
    });
  });

  // ---- WebSocket: the game's database calls, and live pushes ----
  const wss = new WebSocketServer({ server, maxPayload: 2 * 1024 * 1024 });
  wss.on('error', () => {});  // listen errors are reported by server.listen below
  let nextKey = 0;
  wss.on('connection', ws => {
    const key = ++nextKey;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    table.connect(key, text => { if (ws.readyState === 1) ws.send(text); });
    ws.on('message', data => table.message(key, String(data)));
    ws.on('close', () => table.disconnect(key));
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
  }, 10000);

  // ---- Discovery: shout "a Pay Up! table is here" every 2 seconds ----
  const beacon = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let beaconTimer = null;
  beacon.on('error', e => log('Discovery beacon unavailable: ' + e.message));
  let closed = false;
  const startBeacon = () => beacon.bind(() => {
    if (closed) return;
    try { beacon.setBroadcast(true); } catch { return; }
    const shout = () => {
      const msg = Buffer.from(JSON.stringify({ app: 'payup', v: 1, name: hostName, port, players: table.online() }));
      const targets = new Set(['255.255.255.255', ...lanAddresses().map(a => a.broadcast)]);
      for (const t of targets) beacon.send(msg, BEACON_PORT, t, () => {});
    };
    shout(); beaconTimer = setInterval(shout, 2000);
  });

  return new Promise((resolve, reject) => {
    server.once('error', e => { closed = true; clearInterval(heartbeat); try { beacon.close(); } catch { } reject(e); });
    server.listen(port, '0.0.0.0', () => {
      startBeacon();
      const urls = lanAddresses().map(a => `http://${a.address}:${port}`);
      log(`Pay Up! table open on port ${port}` + (urls.length ? `\n  Friends can join at: ${urls.join('  ')}` : ''));
      resolve({
        port, urls, hostName,
        close() {
          closed = true; clearInterval(heartbeat); clearInterval(beaconTimer);
          try { beacon.close(); } catch { }
          for (const c of wss.clients) c.terminate();
          wss.close(); server.close();
          if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (dataFile) { fs.writeFileSync(dataFile, JSON.stringify(db)); } }
        },
      });
    });
  });
}

// Listens for hosts' beacons; calls onHosts([{name, address, port, players, seen}]) as the list changes.
function discover(onHosts) {
  const hosts = new Map();
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  const emit = () => onHosts([...hosts.values()].sort((a, b) => a.name.localeCompare(b.name)));
  sock.on('message', (buf, rinfo) => {
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (m.app !== 'payup') return;
    const key = rinfo.address + ':' + m.port;
    const fresh = !hosts.has(key);
    hosts.set(key, { name: String(m.name).slice(0, 60), address: rinfo.address, port: m.port, players: m.players | 0, seen: Date.now() });
    if (fresh) emit();
  });
  sock.on('error', () => {});
  sock.bind(BEACON_PORT);
  const sweep = setInterval(() => {
    let changed = false;
    for (const [k, h] of hosts) if (Date.now() - h.seen > 6500) { hosts.delete(k); changed = true; }
    if (changed) emit(); else if (hosts.size) emit();
  }, 2000);
  return () => { clearInterval(sweep); try { sock.close(); } catch { } };
}

module.exports = { startServer, discover, lanAddresses, PORT };

if (require.main === module) {
  startServer({ dataFile: path.join(__dirname, 'tables.json') }).catch(e => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy — is another Pay Up! table already open on this computer?` : e.message);
    process.exit(1);
  });
}
