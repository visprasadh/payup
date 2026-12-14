// Stands in for Zoink's runtime: the same zoink.me/people/get/add/update/subscribe
// calls the game already makes, carried to the LAN host over a WebSocket.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  const rand = () => Array.from({ length: 12 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');

  // Who am I? The desktop app passes ?id=&name=; a plain browser remembers them here.
  let id = q.get('id') || store.get('payup-id');
  if (!id) id = 'p_' + rand();
  let name = (q.get('name') || store.get('payup-name') || '').trim();
  if (!name) name = (window.prompt('Your name at the table?') || '').trim().slice(0, 40) || 'Player ' + id.slice(-3).toUpperCase();
  store.set('payup-id', id); store.set('payup-name', name);

  const PEOPLE = [];               // kept current in place, so the game's S.people never goes stale
  let ROWS = [], me = null, ws = null, seq = 0, backoff = 500, everConnected = false;
  const pending = new Map(), outbox = [], subs = [];
  let ready; const meReady = new Promise(r => { ready = r; });

  // A strip at the top when the host can't be reached.
  let bar = null;
  function status(text) {
    if (!text) { if (bar) bar.remove(); bar = null; return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:500;background:var(--ink,#2b2a33);color:var(--paper,#ebe4d5);font:600 14px/1.2 system-ui,sans-serif;padding:9px 16px;border-radius:999px;box-shadow:0 4px 18px rgba(0,0,0,.25)';
      (document.body || document.documentElement).appendChild(bar);
    }
    bar.textContent = text;
  }

  function setPeople(list) { PEOPLE.length = 0; for (const p of list) PEOPLE.push(p); }
  function setRows(rows) { ROWS = rows; for (const f of subs) { try { f({ rows: JSON.parse(JSON.stringify(rows)) }); } catch (e) { console.error(e); } } }

  function connect() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = () => { backoff = 500; ws.send(JSON.stringify({ t: 'hello', id, name })); };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'welcome') {
        me = { id: m.me.id, name: m.me.name, handle: m.me.name.toLowerCase().replace(/\W+/g, '') };
        everConnected = true; status(null);
        setPeople(m.people); ready(me); setRows(m.rows);
        while (outbox.length) ws.send(outbox.shift());
        return;
      }
      if (m.t === 'rows') return setRows(m.rows);
      if (m.t === 'people') return setPeople(m.people);
      const p = pending.get(m.q);
      if (!p) return;
      pending.delete(m.q);
      if (m.err) p.reject(Object.assign(new Error(m.err.message), { code: m.err.code }));
      else p.resolve(m.row);
    };
    ws.onclose = () => {
      for (const p of pending.values()) p.reject(Object.assign(new Error('Lost the host. Reconnecting…'), { code: 'offline' }));
      pending.clear();
      status(everConnected ? 'Lost the host — reconnecting…' : 'Looking for the host…');
      setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000);
    };
  }

  function call(op, args) {
    return new Promise((resolve, reject) => {
      const n = ++seq;
      pending.set(n, { resolve, reject });
      const msg = JSON.stringify({ q: n, op, ...args });
      if (ws && ws.readyState === 1 && me) ws.send(msg); else outbox.push(msg);
    });
  }

  window.zoink = {
    me: () => meReady,
    people: async () => { await meReady; return PEOPLE; },
    get: (db, id) => call('get', { db, id }),
    add: (db, v) => call('add', { db, v }),
    update: (db, id, v, ver) => call('update', { db, id, v, ver }),
    subscribe: (db, opts, cb) => {
      subs.push(cb);
      if (me) setTimeout(() => cb({ rows: JSON.parse(JSON.stringify(ROWS)) }), 0);
      return () => { const i = subs.indexOf(cb); if (i >= 0) subs.splice(i, 1); };
    },
  };

  connect();
})();
