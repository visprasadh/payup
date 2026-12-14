'use strict';
const { app, BrowserWindow, ipcMain, Menu, dialog, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { startServer, discover, lanAddresses, PORT } = require('./server');
const online = require('./game/online');

// `--profile=NAME` keeps a separate identity, so two copies can play on one computer.
const prof = (process.argv.find(a => a.startsWith('--profile=')) || '').slice(10).replace(/[^\w-]/g, '');
if (prof) app.setPath('userData', path.join(app.getPath('appData'), `Pay Up! (${prof})`));

let win = null, table = null, bridge = null, stopDiscovery = null, hosts = [];
const profileFile = () => path.join(app.getPath('userData'), 'profile.json');
function profile() {
  let p = {};
  try { p = JSON.parse(fs.readFileSync(profileFile(), 'utf8')); } catch { }
  if (!p.id) { p.id = 'p_' + crypto.randomBytes(8).toString('hex'); saveProfile(p); }
  return p;
}
function saveProfile(p) { fs.mkdirSync(path.dirname(profileFile()), { recursive: true }); fs.writeFileSync(profileFile(), JSON.stringify(p)); }

const isLauncher = url => /^file:.*\/launcher\.html(\?|#|$)/.test(url || '');
const onLauncher = () => win && !win.isDestroyed() && isLauncher(win.webContents.getURL());
const fromLauncher = e => isLauncher(e.senderFrame && e.senderFrame.url);

// Optional TURN relays for networks where a direct connection fails:
// put [{ "urls": "turn:…", "username": "…", "credential": "…" }] in turn.json in the app's data folder.
function iceServers() {
  try { const t = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'turn.json'), 'utf8')); return Array.isArray(t) ? t : [t]; } catch { return []; }
}
function onlineCode(fresh) {
  const p = profile();
  if (!p.code || fresh) { p.code = online.makeCode(); saveProfile(p); }
  return p.code;
}
function openBridge() {
  closeBridge();
  bridge = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  bridge.webContents.on('console-message', (_e, ...a) => { const m = typeof a[0] === 'object' ? a[0].message : a[1]; if (process.env.PAYUP_DEBUG) console.log(m); });
  bridge.loadFile('bridge.html', { query: { port: String(table.port), code: onlineCode(), ice: JSON.stringify(iceServers()) } });
}
function closeBridge() { if (bridge && !bridge.isDestroyed()) bridge.destroy(); bridge = null; }
function closeTable() { closeBridge(); if (table) { table.close(); table = null; } }
function hostTitle() {
  const invite = inviteAddress();
  setTitle(`Pay Up! — hosting · online code ${onlineCode()}` + (invite ? ` · LAN ${invite.replace('http://', '')}` : ''));
}
const inviteAddress = () => { const a = lanAddresses()[0]; return a ? `http://${a.address}:${PORT}` : null; };

function setTitle(t) { if (win) win.setTitle(t); }
function gameURL(base, extra = {}) {
  const p = profile();
  return `${base}/?${new URLSearchParams({ id: p.id, name: p.name || 'Player', ...extra })}`;
}

function showLauncher() {
  setTitle('Pay Up!');
  win.loadFile('launcher.html');
}

function reachable(base) {
  return new Promise(resolve => {
    const req = http.get(base + '/lan.js', { timeout: 3000 }, res => { res.resume(); resolve(res.statusCode === 200); });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

ipcMain.handle('profile', e => fromLauncher(e) ? profile() : null);
ipcMain.handle('save-name', (e, name) => {
  if (!fromLauncher(e)) return;
  const p = profile(); p.name = String(name).trim().slice(0, 40); saveProfile(p);
});
ipcMain.handle('host', async e => {
  if (!fromLauncher(e)) return;
  if (!table) {
    try {
      table = await startServer({
        dataFile: path.join(app.getPath('userData'), 'tables.json'),
        hostName: `${profile().name}’s table`,
      });
    } catch (err) {
      return { error: err.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Is Pay Up! already hosting on this computer? Join it instead: 127.0.0.1` : err.message };
    }
  }
  if (!bridge) openBridge();
  await win.loadURL(gameURL(`http://127.0.0.1:${table.port}`, { code: onlineCode() }));
  hostTitle();
  buildMenu();
});
ipcMain.handle('join-online', async (e, code) => {
  if (!fromLauncher(e)) return;
  if (!online.valid(code)) return { error: 'Codes look like 7-tiger-harbour: a number and two words.' };
  const c = online.normalize(code), p = profile();
  await win.loadFile('game/index.html', { query: { online: c, id: p.id, name: p.name || 'Player', ice: JSON.stringify(iceServers()) } });
  setTitle(`Pay Up! — online at ${c}`);
  buildMenu();
});
async function newCode() {
  if (!table) return;
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['New code', 'Cancel'], defaultId: 0, cancelId: 1,
    message: 'Make a new online code?', detail: 'Friends playing online will be disconnected and need the new code. Friends on your network stay connected.',
  });
  if (response !== 0) return;
  onlineCode(true); openBridge();
  await win.loadURL(gameURL(`http://127.0.0.1:${table.port}`, { code: onlineCode() }));
  hostTitle(); buildMenu();
}
ipcMain.handle('join', async (e, address) => {
  if (!fromLauncher(e)) return;
  let a = String(address).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[\w.-]+(:\d{1,5})?$/.test(a)) return { error: 'That doesn’t look like an address. Try something like 192.168.1.20' };
  if (!a.includes(':')) a += ':' + PORT;
  const base = 'http://' + a;
  if (!(await reachable(base))) return { error: `Couldn’t reach a table at ${a}. Is it open, and are you on the same network?` };
  await win.loadURL(gameURL(base));
  setTitle(`Pay Up! — at ${hosts.find(h => `${h.address}:${h.port}` === a)?.name || a}`);
  buildMenu();
});

async function leave() {
  if (onLauncher()) return;
  if (table) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Close table', 'Keep playing'], defaultId: 1, cancelId: 1,
      message: 'Close your table?', detail: 'Everyone playing at it will be disconnected. Games are saved, and come back when you host again.',
    });
    if (response !== 0) return;
    closeTable();
  }
  showLauncher(); buildMenu();
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  const invite = table && inviteAddress();
  const code = table && onlineCode();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Table', submenu: [
        { label: table ? 'Close Table…' : 'Leave Table', accelerator: 'CmdOrCtrl+Shift+L', enabled: !onLauncher(), click: leave },
        { type: 'separator' },
        { label: code ? `Copy Online Code (${code})` : 'Copy Online Code', enabled: !!code, click: () => clipboard.writeText(code) },
        { label: 'New Online Code…', enabled: !!table, click: newCode },
        { label: invite ? `Copy LAN Address (${invite.replace('http://', '')})` : 'Copy LAN Address', enabled: !!invite, click: () => clipboard.writeText(invite) },
        ...(mac ? [] : [{ type: 'separator' }, { role: 'quit' }]),
      ],
    },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 960, minWidth: 900, minHeight: 640,
    backgroundColor: '#ebe4d5', title: 'Pay Up!', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', e => e.preventDefault());
  // Stay on the table; send any other link to the real browser.
  win.webContents.on('will-navigate', (e, url) => {
    const cur = win.webContents.getURL();
    if (new URL(url).origin === new URL(cur).origin && !url.startsWith('file:')) return;
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || url.startsWith('file:')) return;
    dialog.showMessageBox(win, { type: 'warning', message: 'Lost the table', detail: `Couldn’t load ${url} (${desc}).` }).then(() => { closeTable(); showLauncher(); buildMenu(); });
  });
  win.on('closed', () => { win = null; closeTable(); });
  showLauncher();
  buildMenu();
}

app.whenReady().then(() => {
  stopDiscovery = discover(list => { hosts = list; if (onLauncher()) win.webContents.send('hosts', list); });
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); else closeTable(); });
app.on('before-quit', () => { closeTable(); if (stopDiscovery) stopDiscovery(); });
