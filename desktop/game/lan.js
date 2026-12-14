// Stands in for Zoink's runtime: the same zoink.me/people/get/add/update/subscribe
// calls the game already makes, carried to the host over a WebSocket on the LAN,
// over WebRTC when the page was opened with ?online=<code>, or — on the web, with
// ?host=<code> — kept right here in the host's tab and served to friends over WebRTC.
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
      bar.style.cssText = 'position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));max-width:calc(100vw - 24px);text-align:center;transform:translateX(-50%);z-index:500;background:var(--ink,#2b2a33);color:var(--paper,#ebe4d5);font:600 14px/1.2 system-ui,sans-serif;padding:9px 16px;border-radius:999px;box-shadow:0 4px 18px rgba(0,0,0,.25)';
      (document.body || document.documentElement).appendChild(bar);
    }
    bar.textContent = text;
  }

  function setPeople(list) { PEOPLE.length = 0; for (const p of list) PEOPLE.push(p); }
  function setRows(rows) { ROWS = rows; for (const f of subs) { try { f({ rows: JSON.parse(JSON.stringify(rows)) }); } catch (e) { console.error(e); } } }

  // ---- Online: a WebSocket look-alike over the code's WebRTC room ----
  const online = q.get('online');
  let room = null, roleA = null, wireA = null, hostPeer = null, cur = null, blocked = false;
  function openCur() { if (cur && cur.readyState === 0 && hostPeer) { cur.readyState = 1; if (cur.onopen) cur.onopen(); } }
  function dropCur() { if (cur && cur.readyState === 1) { cur.readyState = 3; if (cur.onclose) cur.onclose(); } }
  function rtcSocket() {
    if (!room) {
      let ice = []; try { ice = JSON.parse(q.get('ice') || '[]'); } catch (e) { }
      room = window.PayUpOnline.openRoom(online, ice);
      roleA = room.makeAction('role'); wireA = room.makeAction('wire');
      roleA.onMessage((m, ctx) => {
        if (m !== 'host') return;
        // A new host peer (the host reloaded or reopened): start over so we say hello to it.
        if (hostPeer && hostPeer !== ctx.peerId) { hostPeer = ctx.peerId; dropCur(); return; }
        hostPeer = ctx.peerId; openCur();
      });
      wireA.onMessage((d, ctx) => { if (ctx.peerId === hostPeer && cur && cur.readyState === 1 && cur.onmessage) cur.onmessage({ data: d }); });
      room.onPeerJoin(({ peerId }) => roleA.send('who', { target: peerId }).catch(() => { }));
      room.onPeerLeave(({ peerId }) => { if (peerId === hostPeer) { hostPeer = null; dropCur(); } });
      room.onError(e => {
        console.warn('[payup]', e.code, e.message);
        if (e.code === 'peer-connect-failed' && !hostPeer) blocked = true, status(e.turnConfigured
          ? 'Found the table, but couldn’t connect, even through the relay. Still trying…'
          : 'Found the table, but your two networks can’t connect directly. This needs a relay (TURN) server; see the Pay Up! README. Still trying…');
      });
      status('Finding the table “' + online + '”…');
      setTimeout(() => { if (!everConnected && !blocked) status('Still looking for “' + online + '”. Check the code with the host, and that their table is open.'); }, 25000);
    }
    const s = { readyState: 0, send(d) { if (s.readyState === 1 && hostPeer) wireA.send(d, { target: hostPeer }).catch(() => { }); }, close() { } };
    cur = s; setTimeout(openCur, 0);
    return s;
  }

  // ---- Web host: this tab is the table ----
  const hostCode = q.get('host');
  const STORE = 'payup-web-tables';
  function localSocket() {
    const s = { readyState: 0, send(d) { setTimeout(() => keeper.message('self', d), 0); }, close() { } };
    let db = { rows: [] };
    try { db = JSON.parse(store.get(STORE) || '{"rows":[]}'); } catch (e) { }
    let t = null;
    const save = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        // Browser storage is small: drop the oldest tables if it fills up.
        for (;;) {
          try { localStorage.setItem(STORE, JSON.stringify(db)); return; }
          catch (e) { if (db.rows.length <= 1) return; db.rows.length = Math.floor(db.rows.length * 0.8); }
        }
      }, 200);
    };
    addEventListener('pagehide', () => { clearTimeout(t); try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { } });
    const keeper = window.PayUpTable.createTable({ db, save, hostName: name + '’s table', maxStored: 100 });
    keeper.connect('self', text => setTimeout(() => { if (s.onmessage) s.onmessage({ data: text }); }, 0));

    let ice = []; try { ice = JSON.parse(q.get('ice') || '[]'); } catch (e) { }
    const r = window.PayUpOnline.openRoom(hostCode, ice);
    const role = r.makeAction('role'), wire = r.makeAction('wire'), linked = new Set();
    role.onMessage((m, ctx) => { if (m === 'who') role.send('host', { target: ctx.peerId }).catch(() => { }); });
    wire.onMessage((d, ctx) => {
      if (typeof d !== 'string' || d.length > 2e6) return;
      if (!linked.has(ctx.peerId)) { linked.add(ctx.peerId); keeper.connect(ctx.peerId, text => wire.send(text, { target: ctx.peerId }).catch(() => { })); }
      keeper.message(ctx.peerId, d);
    });
    r.onPeerJoin(({ peerId }) => role.send('host', { target: peerId }).catch(() => { }));
    r.onPeerLeave(({ peerId }) => { linked.delete(peerId); keeper.disconnect(peerId); });
    r.onError(e => {
      console.warn('[payup]', e.code, e.message);
      if (e.code === 'peer-connect-failed') {
        status(e.turnConfigured ? 'A friend found your table but couldn’t connect, even through the relay.'
          : 'A friend found your table but your networks can’t connect directly. This needs a relay (TURN) server; see the README.');
        setTimeout(() => status(null), 30000);
      }
    });
    setTimeout(() => { s.readyState = 1; if (s.onopen) s.onopen(); }, 0);
    return s;
  }

  // ---- The host shows its online code in a corner, ready to copy ----
  function codeChip(code, link) {
    const show = () => {
      const st = document.createElement('style');
      st.textContent = '#payup-code{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));z-index:300;display:flex;align-items:center;gap:10px;background:var(--card,#f5efe2);color:var(--ink,#2b2a33);border:1.5px solid var(--ink,#2b2a33);box-shadow:3px 3px 0 var(--pink,#d4418a);padding:7px 8px 7px 12px;font:600 13px/1.1 var(--fd,system-ui),sans-serif;max-width:calc(100vw - 28px)}'
        + '#payup-code b{font-family:var(--fm,monospace);font-size:14px;white-space:nowrap}'
        + '#payup-code button{font:700 12px var(--fd,system-ui),sans-serif;border:1.5px solid currentColor;background:transparent;color:inherit;padding:4px 8px;cursor:pointer;white-space:nowrap;touch-action:manipulation}'
        + '#payup-code button.p{background:var(--blue,#1d629f);color:var(--onb,#fff)}'
        + '#payup-code button.x{border:0;font-size:16px;opacity:.6}'
        + 'body.payup-coded{padding-bottom:64px}'
        + '@media (max-width:600px),(max-height:500px){#payup-code{gap:6px;padding:5px 4px 5px 9px;font-size:12px}#payup-code .l{display:none}#payup-code b{font-size:13px}#payup-code button{padding:6px 8px}#payup-code button.x{padding:6px 4px}body.payup-coded{padding-bottom:54px}}'
        + '@media (max-height:500px) and (orientation:landscape) and (min-width:600px){body.payup-coded:has(.tablewrap) #payup-code{left:auto;right:max(14px,env(safe-area-inset-right))}body.payup-coded:has(.tablewrap){padding-bottom:0}}';;
      document.head.appendChild(st);
      const d = document.createElement('div');
      d.id = 'payup-code';
      const share = link && navigator.share && matchMedia('(pointer:coarse)').matches;
      d.innerHTML = '<span class="l" style="opacity:.65">Online code</span><b></b>'
        + '<button class="p">Copy</button>'
        + (link ? '<button data-link>' + (share ? 'Share' : 'Copy link') + '</button>' : '')
        + '<button class="x" aria-label="Hide">×</button>';
      d.querySelector('b').textContent = code;
      const btns = d.querySelectorAll('button'), copy = btns[0], hide = btns[btns.length - 1];
      const copier = (b, text, label) => () => navigator.clipboard.writeText(text).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = label, 1500); });
      copy.onclick = copier(copy, code, 'Copy');
      if (link) {
        const l = d.querySelector('[data-link]');
        l.onclick = share
          ? () => navigator.share({ title: 'Pay Up!', text: 'Join my Pay Up! table. Code: ' + code, url: link }).catch(() => {})
          : copier(l, link, 'Copy link');
      }
      hide.onclick = () => { d.remove(); document.body.classList.remove('payup-coded'); };
      document.body.appendChild(d);
      document.body.classList.add('payup-coded');
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
  if (q.get('code')) codeChip(q.get('code'));
  if (hostCode) codeChip(hostCode, new URL('./?join=' + encodeURIComponent(hostCode), location.href).href);

  function connect() {
    ws = hostCode ? localSocket() : online ? rtcSocket() : new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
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

  // One tab per browser may host: a second would fight the first for the code.
  if (hostCode && navigator.locks) {
    navigator.locks.request('payup-host', { ifAvailable: true }, lock => {
      if (!lock) { status('Your table is already open in another tab. Close this one.'); return; }
      connect();
      return new Promise(() => { });   // hold the lock while this tab is open
    });
  } else connect();
})();
