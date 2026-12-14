// The table keeper: holds the games, checks versions so two players can't
// overwrite each other, and pushes every change to everyone connected.
// Runs in the Node server (LAN) and in a host's browser tab (web).
(function (root) {
  'use strict';
  const MAX_ROWS = 150;

  // db: { rows, people } (mutated in place); save(): persist db; log(text)
  function createTable({ db, save = () => { }, log = () => { }, hostName = 'Pay Up!', maxStored = 500 }) {
    db.rows = db.rows || [];
    const people = new Map((db.people || []).map(p => [p.id, { ...p, online: false }]));
    const clients = new Map();   // key → { send(text), me }
    const listRows = () => db.rows.slice(0, MAX_ROWS);
    const listPeople = () => [...people.values()];
    const broadcast = msg => { const s = JSON.stringify(msg); for (const c of clients.values()) if (c.me) c.send(s); };
    const fail = (code, message) => { const e = new Error(message); e.code = code; throw e; };
    const clean = v => { const o = {}; for (const [k, x] of Object.entries(v || {})) if (!['id', 'version', 'created_at'].includes(k)) o[k] = x; return o; };
    const rid = () => 'g_' + Array.from({ length: 12 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

    const ops = {
      get({ id }) { const r = db.rows.find(r => r.id === id); if (!r) fail('not_found', 'That table is gone.'); return r; },
      add({ v }) {
        const r = { id: rid(), version: 1, created_at: new Date().toISOString(), ...clean(v) };
        db.rows.unshift(r);
        if (db.rows.length > maxStored) db.rows.length = maxStored;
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

    return {
      connect(key, send) { clients.set(key, { send, me: null }); },
      message(key, raw) {
        const c = clients.get(key);
        if (!c) return;
        let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hello') {
          const id = String(m.id || '').slice(0, 64), name = String(m.name || '').trim().slice(0, 40) || 'Player';
          if (!id) return;
          c.me = { id, name };
          people.set(id, { id, name, handle: name.toLowerCase().replace(/\W+/g, ''), online: true });
          db.people = listPeople().map(({ online, ...p }) => p); save();
          c.send(JSON.stringify({ t: 'welcome', me: c.me, people: listPeople(), rows: listRows(), host: hostName }));
          broadcast({ t: 'people', people: listPeople() });
          log(`${name} joined`);
          return;
        }
        if (!c.me || !Object.prototype.hasOwnProperty.call(ops, m.op)) return;
        try {
          const row = ops[m.op](m);
          c.send(JSON.stringify({ q: m.q, row }));
          if (m.op !== 'get') { save(); broadcast({ t: 'rows', rows: listRows() }); }
        } catch (e) {
          c.send(JSON.stringify({ q: m.q, err: { code: e.code || 'error', message: e.message } }));
        }
      },
      disconnect(key) {
        const c = clients.get(key);
        clients.delete(key);
        if (!c || !c.me) return;
        const still = [...clients.values()].some(x => x.me && x.me.id === c.me.id);
        const p = people.get(c.me.id);
        if (p && !still) { p.online = false; broadcast({ t: 'people', people: listPeople() }); log(`${c.me.name} left`); }
      },
      online: () => listPeople().filter(p => p.online).length,
    };
  }

  const api = { createTable };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PayUpTable = api;
})(typeof window !== 'undefined' ? window : globalThis);
