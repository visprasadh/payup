// Pay Up! LAN host: serves the game, keeps the tables, pushes every change to
// every player, and announces itself on the network so others can find it.
// Runs inside the Electron app when you host, or on its own: `node server.js`.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const dgram = require('dgram');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PAYUP_PORT || 47820;  // game: HTTP + WebSocket
const BEACON_PORT = 47821;   // discovery: UDP broadcast
const GAME_DIR = path.join(__dirname, 'game');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const MAX_ROWS = 150;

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
  // Earlier tables first-seen people, so invites still show who played before.
  const people = new Map((db.people || []).map(p => [p.id, { ...p, online: false }]));
  const listRows = () => db.rows.slice(0, MAX_ROWS);
  const listPeople = () => [...people.values()];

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
  const broadcast = msg => { const s = JSON.stringify(msg); for (const c of wss.clients) if (c.readyState === 1 && c.me) c.send(s); };
  const pushRows = () => broadcast({ t: 'rows', rows: listRows() });
  const pushPeople = () => broadcast({ t: 'people', people: listPeople() });
  const fail = (code, message) => { const e = new Error(message); e.code = code; throw e; };
  const clean = v => { const o = {}; for (const [k, x] of Object.entries(v || {})) if (!['id', 'version', 'created_at'].includes(k)) o[k] = x; return o; };

  const ops = {
    get({ id }) { const r = db.rows.find(r => r.id === id); if (!r) fail('not_found', 'That table is gone.'); return r; },
    add({ v }) {
      const r = { id: 'g_' + crypto.randomBytes(6).toString('hex'), version: 1, created_at: new Date().toISOString(), ...clean(v) };
      db.rows.unshift(r);
      if (db.rows.length > 500) db.rows.length = 500;
      return r;
    },
    update({ id, v, ver }) {
      const r = db.rows.find(r => r.id === id);
      if (!r) fail('not_found', 'That table is gone.');
      if (ver != null && r.version !== ver) fail('stale', 'Someone moved first.');  // the game retries
      Object.assign(r, clean(v)); r.version++;
      return r;
    },
  };

  wss.on('connection', ws => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', data => {
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m.t === 'hello') {
        const id = String(m.id || '').slice(0, 64), name = String(m.name || '').trim().slice(0, 40) || 'Player';
        if (!id) return ws.close();
        ws.me = { id, name };
        people.set(id, { id, name, handle: name.toLowerCase().replace(/\W+/g, ''), online: true });
        db.people = listPeople().map(({ online, ...p }) => p); save();
        ws.send(JSON.stringify({ t: 'welcome', me: ws.me, people: listPeople(), rows: listRows(), host: hostName }));
        pushPeople();
        log(`${name} joined`);
        return;
      }
      if (!ws.me || !ops[m.op]) return;
      try {
        const row = ops[m.op](m);
        ws.send(JSON.stringify({ q: m.q, row }));
        if (m.op !== 'get') { save(); pushRows(); }
      } catch (e) {
        ws.send(JSON.stringify({ q: m.q, err: { code: e.code || 'error', message: e.message } }));
      }
    });
    ws.on('close', () => {
      if (!ws.me) return;
      const still = [...wss.clients].some(c => c !== ws && c.me && c.me.id === ws.me.id);
      const p = people.get(ws.me.id);
      if (p && !still) { p.online = false; pushPeople(); log(`${ws.me.name} left`); }
    });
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
      const msg = Buffer.from(JSON.stringify({ app: 'payup', v: 1, name: hostName, port, players: listPeople().filter(p => p.online).length }));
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
