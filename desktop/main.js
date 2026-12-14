'use strict';
const { app, BrowserWindow, ipcMain, Menu, dialog, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { startServer, discover, lanAddresses, PORT } = require('./server');

// `--profile=NAME` keeps a separate identity, so two copies can play on one computer.
const prof = (process.argv.find(a => a.startsWith('--profile=')) || '').slice(10).replace(/[^\w-]/g, '');
if (prof) app.setPath('userData', path.join(app.getPath('appData'), `Pay Up! (${prof})`));

let win = null, table = null, stopDiscovery = null, hosts = [];
const profileFile = () => path.join(app.getPath('userData'), 'profile.json');
function profile() {
  let p = {};
  try { p = JSON.parse(fs.readFileSync(profileFile(), 'utf8')); } catch { }
  if (!p.id) { p.id = 'p_' + crypto.randomBytes(8).toString('hex'); saveProfile(p); }
  return p;
}
function saveProfile(p) { fs.mkdirSync(path.dirname(profileFile()), { recursive: true }); fs.writeFileSync(profileFile(), JSON.stringify(p)); }

const onLauncher = () => win && !win.isDestroyed() && win.webContents.getURL().startsWith('file:');
const fromLauncher = e => (e.senderFrame && e.senderFrame.url || '').startsWith('file:');
const inviteAddress = () => { const a = lanAddresses()[0]; return a ? `http://${a.address}:${PORT}` : null; };

function setTitle(t) { if (win) win.setTitle(t); }
function gameURL(base) {
  const p = profile();
  return `${base}/?${new URLSearchParams({ id: p.id, name: p.name || 'Player' })}`;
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
  const invite = inviteAddress();
  await win.loadURL(gameURL(`http://127.0.0.1:${table.port}`));
  setTitle(invite ? `Pay Up! — hosting · friends join at ${invite.replace('http://', '')}` : 'Pay Up! — hosting (no network found)');
  buildMenu();
});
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
    table.close(); table = null;
  }
  showLauncher(); buildMenu();
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  const invite = table && inviteAddress();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Table', submenu: [
        { label: table ? 'Close Table…' : 'Leave Table', accelerator: 'CmdOrCtrl+Shift+L', enabled: !onLauncher(), click: leave },
        { type: 'separator' },
        { label: invite ? `Copy Invite Address (${invite.replace('http://', '')})` : 'Copy Invite Address', enabled: !!invite, click: () => clipboard.writeText(invite) },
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
    dialog.showMessageBox(win, { type: 'warning', message: 'Lost the table', detail: `Couldn’t load ${url} (${desc}).` }).then(() => { if (table) { table.close(); table = null; } showLauncher(); buildMenu(); });
  });
  win.on('closed', () => { win = null; });
  showLauncher();
  buildMenu();
}

app.whenReady().then(() => {
  stopDiscovery = discover(list => { hosts = list; if (onLauncher()) win.webContents.send('hosts', list); });
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); else if (table) { table.close(); table = null; } });
app.on('before-quit', () => { if (table) { table.close(); table = null; } if (stopDiscovery) stopDiscovery(); });
