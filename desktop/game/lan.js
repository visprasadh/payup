// Stands in for Zoink's runtime: the same zoink.me/people/get/add/update/subscribe
// calls the game already makes, carried to the host over a WebSocket on the LAN,
// or over WebRTC when the page was opened with ?online=<code>.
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

  // ---- Online: a WebSocket look-alike over the code's WebRTC room ----
  const online = q.get('online');
  let room = null, roleA = null, wireA = null, hostPeer = null, cur = null;
  function openCur() { if (cur && cur.readyState === 0 && hostPeer) { cur.readyState = 1; if (cur.onopen) cur.onopen(); } }
  function dropCur() { if (cur && cur.readyState === 1) { cur.readyState = 3; if (cur.onclose) cur.onclose(); } }
  function rtcSocket() {
    if (!room) {
      let ice = []; try { ice = JSON.parse(q.get('ice') || '[]'); } catch (e) { }
      room = window.PayUpOnline.openRoom(online, ice);
      roleA = room.makeAction('role'); wireA = room.makeAction('wire');
      roleA.onMessage((m, ctx) => { if (m === 'host') { hostPeer = ctx.peerId; openCur(); } });
      wireA.onMessage((d, ctx) => { if (ctx.peerId === hostPeer && cur && cur.readyState === 1 && cur.onmessage) cur.onmessage({ data: d }); });
      room.onPeerJoin(({ peerId }) => roleA.send('who', { target: peerId }).catch(() => { }));
      room.onPeerLeave(({ peerId }) => { if (peerId === hostPeer) { hostPeer = null; dropCur(); } });
      status('Finding the table “' + online + '”…');
      setTimeout(() => { if (!everConnected) status('Still looking for “' + online + '”. Check the code with the host, and that their table is open.'); }, 25000);
    }
    const s = { readyState: 0, send(d) { if (s.readyState === 1 && hostPeer) wireA.send(d, { target: hostPeer }).catch(() => { }); }, close() { } };
    cur = s; setTimeout(openCur, 0);
    return s;
  }

  // ---- The host shows its online code in a corner, ready to copy ----
  function codeChip(code) {
    const show = () => {
      const d = document.createElement('div');
      d.id = 'payup-code';
      d.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:300;display:flex;align-items:center;gap:10px;background:var(--card,#f5efe2);color:var(--ink,#2b2a33);border:1.5px solid var(--ink,#2b2a33);box-shadow:3px 3px 0 var(--pink,#d4418a);padding:7px 8px 7px 12px;font:600 13px/1.1 var(--fd,system-ui),sans-serif';
      d.innerHTML = '<span style="opacity:.65">Online code</span><b style="font-family:var(--fm,monospace);font-size:14px"></b>'
        + '<button style="font:700 12px var(--fd,system-ui),sans-serif;border:1.5px solid currentColor;background:var(--blue,#1d629f);color:var(--onb,#fff);padding:4px 8px;cursor:pointer">Copy</button>'
        + '<button aria-label="Hide" style="border:0;background:none;color:inherit;font-size:16px;cursor:pointer;opacity:.6">×</button>';
      d.querySelector('b').textContent = code;
      const [copy, hide] = d.querySelectorAll('button');
      copy.onclick = () => navigator.clipboard.writeText(code).then(() => { copy.textContent = 'Copied'; setTimeout(() => copy.textContent = 'Copy', 1500); });
      hide.onclick = () => d.remove();
      document.body.appendChild(d);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
  if (q.get('code')) codeChip(q.get('code'));

  function connect() {
    ws = online ? rtcSocket() : new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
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
      if (online) status('The host left — waiting for them to come back…');
      else status(everConnected ? 'Lost the host — reconnecting…' : 'Looking for the host…');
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
