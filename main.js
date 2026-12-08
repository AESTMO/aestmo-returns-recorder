const { app, BrowserWindow, ipcMain, dialog, session, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');

/* ---------- auto-update ---------- */
const UPDATE_URL = process.env.AESTMO_UPDATE_URL || 'https://raw.githubusercontent.com/AESTMO/aestmo-returns-recorder/updates/version.json';
let ready = null;          // { version, file, notes } once a new setup is downloaded and verified
let checking = false;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkForUpdate(manual) {
  if (checking) return;
  checking = true;
  try {
    const r = await net.fetch(UPDATE_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const info = await r.json();
    if (!newer(info.version, ready ? ready.version : app.getVersion())) {
      if (manual && win) win.webContents.send('update', ready ? { state: 'ready', version: ready.version, notes: ready.notes } : { state: 'none', version: app.getVersion() });
      return;
    }
    ready = null; // a newer version replaces one that was already downloaded
    if (win) win.webContents.send('update', { state: 'downloading', version: info.version });
    const dir = path.join(app.getPath('userData'), 'updates'); await fs.promises.mkdir(dir, { recursive: true });
    for (const f of await fs.promises.readdir(dir)) await fs.promises.rm(path.join(dir, f), { force: true });
    const is32 = process.arch === 'ia32' && info.url_ia32;
    const url = is32 ? info.url_ia32 : info.url, want = is32 ? info.sha256_ia32 : info.sha256;
    const file = path.join(dir, `setup-${info.version}.exe`);
    const res = await net.fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('download HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (want && sha !== want.toLowerCase()) throw new Error('downloaded file is damaged (checksum mismatch)');
    await fs.promises.writeFile(file, buf);
    ready = { version: info.version, file, notes: info.notes || '' };
    if (win) win.webContents.send('update', { state: 'ready', version: ready.version, notes: ready.notes });
  } catch (e) {
    if (manual && win) win.webContents.send('update', { state: 'error', message: String(e.message || e) });
  } finally { checking = false; }
}
function runSetup(relaunch) {
  if (!ready) return false;
  const args = ['/S']; if (relaunch) args.push('/RELAUNCH');
  spawn(ready.file, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  ready = null; return true;
}

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win;
const panels = new Map();
const defaultFolder = () => path.join(app.getPath('documents'), 'Aestmo Returns');
const safe = s => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '_');
const target = (root, parts) => path.join(root, ...parts.map(safe));

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600,
    title: 'Aestmo Returns Recorder', backgroundColor: '#e9eaec', autoHideMenuBar: true,
    icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.setMenuBarVisibility(false);
  win.maximize();
  win.loadFile(path.join(__dirname, 'app', 'index.html'));

  // Ask before closing while a packet is recording
  win.webContents.on('will-prevent-unload', e => {
    const c = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Keep recording', 'Close anyway'], defaultId: 0, cancelId: 0,
      title: 'Recording in progress', message: 'A packet is still recording. Close the app and lose this video?' });
    if (c === 1) e.preventDefault();
  });
  // Links open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  const allow = ['media', 'mediaKeySystem', 'clipboard-sanitized-write', 'fullscreen'];
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allow.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allow.includes(perm));

  ipcMain.handle('defaultFolder', () => defaultFolder());
  ipcMain.handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose folder for return videos', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('write', async (e, root, parts, name, buf) => {
    const dir = target(root, parts); await fs.promises.mkdir(dir, { recursive: true });
    const f = path.join(dir, safe(name)); await fs.promises.writeFile(f, Buffer.from(buf)); return f;
  });
  ipcMain.handle('read', async (e, root, parts) => {
    const b = await fs.promises.readFile(target(root, parts)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  });
  ipcMain.handle('list', async (e, root, parts) => {
    try { return (await fs.promises.readdir(target(root, parts), { withFileTypes: true })).filter(d => d.isFile()).map(d => d.name); } catch { return []; }
  });
  // Seller panel windows: one per platform + account, each with its own saved login (like a separate browser profile).
  // Staff log in themselves; the app never sees or stores passwords.
  ipcMain.handle('openPanel', async (e, platform, account, url) => {
    if (!/^https:\/\//i.test(url || '')) return 'bad-url';
    const key = `${platform}-${account}`.replace(/[^\w-]/g, '_');
    let w = panels.get(key);
    if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.focus(); if (w.webContents.getURL() !== url) w.loadURL(url).catch(() => {}); return 'focused'; }
    const ses = session.fromPartition('persist:panel-' + key);
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'clipboard-sanitized-write'));
    w = new BrowserWindow({ width: 1300, height: 850, title: `${platform} · ${account} — seller panel`, autoHideMenuBar: true, icon: path.join(__dirname, 'app', 'icon.png'),
      webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true } });
    w.setMenuBarVisibility(false);
    w.on('page-title-updated', ev => { ev.preventDefault(); });
    w.webContents.on('before-input-event', (ev, input) => {
      if (input.type !== 'keyDown') return;
      if (input.alt && input.key === 'ArrowLeft' && w.webContents.canGoBack()) w.webContents.goBack();
      else if (input.key === 'F5') w.webContents.reload();
    });
    w.on('closed', () => panels.delete(key));
    panels.set(key, w);
    w.loadURL(url).catch(() => {});
    return 'opened';
  });
  ipcMain.handle('removeFile', async (e, root, parts, name) => {
    try { await fs.promises.rm(path.join(target(root, parts), safe(name)), { force: true }); return true; } catch { return false; }
  });
  ipcMain.handle('copyAll', async (e, from, to) => {
    if (!from || !to || path.resolve(from) === path.resolve(to)) return 'same';
    let has = false; try { has = (await fs.promises.readdir(from)).length > 0; } catch {}
    if (!has) return 'empty';
    const c = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Copy old claims', 'No, start empty'], defaultId: 0, cancelId: 1,
      title: 'Old claims', message: 'Copy the claims already saved on this PC into the new folder?', detail: `From: ${from}\nTo: ${to}\n\nThe old folder is not deleted.` });
    if (c !== 0) return 'skipped';
    try { await fs.promises.cp(from, to, { recursive: true, force: false, errorOnExist: false }); return 'copied'; } catch (err) { return 'error: ' + err.message; }
  });
  ipcMain.handle('exists', async (e, root) => { try { await fs.promises.mkdir(root, { recursive: true }); return true; } catch { return false; } });
  ipcMain.handle('openFolder', async (e, root, parts) => {
    const d = target(root, parts || []); await fs.promises.mkdir(d, { recursive: true }); return shell.openPath(d);
  });
  ipcMain.handle('version', () => app.getVersion());
  ipcMain.handle('checkUpdate', () => checkForUpdate(true));
  ipcMain.handle('installUpdate', () => { if (runSetup(true)) { quittingForUpdate = true; app.quit(); return true; } return false; });

  createWindow();
  setTimeout(() => checkForUpdate(false), 5000);           // shortly after opening
  setInterval(() => checkForUpdate(false), 10 * 1000);        // then every 10 seconds
});

let quittingForUpdate = false;
// "Install when I close": if an update is waiting, install it silently when staff close the app (no relaunch)
app.on('will-quit', () => { if (!quittingForUpdate && ready && process.platform === 'win32') runSetup(false); });
app.on('window-all-closed', () => app.quit());
