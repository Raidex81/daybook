// Yliop (first published as Daybook) — Electron main process.
// Keeps the diary data in a local JSON file, guards IPC, and handles
// printing, PDF export and saving files. All network traffic (Supabase sync)
// happens in the sandboxed renderer under a strict CSP.
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu, net, Notification, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DATA_FILE = () => path.join(app.getPath('userData'), 'daybook-data.json');
const SESSION_FILE = () => path.join(app.getPath('userData'), 'session.bin');
const BACKUP_DIR = () => path.join(app.getPath('userData'), 'backups');
const ATT_DIR = () => path.join(app.getPath('userData'), 'attachments');
const INDEX = path.join(__dirname, 'src', 'index.html');

// The app was first published as "Daybook". Keep using that data folder so nobody loses their diary
// after the rename to Yliop.
app.setPath('userData', path.join(app.getPath('appData'), 'Daybook'));

let win = null;
// Started by Windows at sign-in (for payment reminders): open minimised instead of in the person's face.
const STARTED_HIDDEN = process.argv.includes('--hidden');

// One Yliop at a time. Opening it again brings the running one to the front.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => { showWindow(); takeAuthLink(argv); });

// ---------- password recovery links (yliop://reset#…) ----------
// The reset email can open Yliop directly. The link is only kept, never acted on here: the page
// accepts it only if this Yliop asked for a reset for that same email in the last 2 hours, so a
// link planted by someone else can't sign this computer into their account.
let authLink = null;
function takeAuthLink(argv) {
  const a = (argv || []).find(x => typeof x === 'string' && /^yliop:\/\/reset\b/i.test(x));
  if (!a || a.length > 8192) return;
  authLink = a;
  if (win && !win.isDestroyed() && !isLocked()) win.webContents.send('app:authlink');
}
takeAuthLink(process.argv);
if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient('yliop', process.execPath, [path.resolve(process.argv[1])]); }
else app.setAsDefaultProtocolClient('yliop');
function showWindow(hash, action) {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (hash) win.webContents.send('app:nav', hash);
  if (action) win.webContents.send('app:action', action);
}

function createWindow() {
  win = new BrowserWindow({
    show: !STARTED_HIDDEN,
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    title: 'Yliop',
    backgroundColor: '#fbf7f0',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
      devTools: !app.isPackaged // no developer console in the installed app (it could read the diary)
    }
  });
  win.loadFile(INDEX);
  // YLIOP_SMOKE=1 (release check on GitHub): open the installed build, check the page really shows, quit.
  if (process.env.YLIOP_SMOKE) {
    const errors = [];
    win.webContents.on('did-fail-load', (_e, code, desc, url) => errors.push(`page did not load: ${code} ${desc} ${url}`));
    win.webContents.on('render-process-gone', () => errors.push('the page crashed'));
    win.webContents.on('preload-error', (_e, p, err) => errors.push(`preload failed: ${err && err.message}`));
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const n = await win.webContents.executeJavaScript("document.querySelector('#view') ? document.querySelector('#view').children.length : 0").catch(() => 0);
      const api = await win.webContents.executeJavaScript("typeof window.daybook === 'object' && typeof window.daybook.lock === 'object'").catch(() => false);
      if (!n) errors.push('the page is empty'); if (!api) errors.push('the app bridge is missing');
      console.log(errors.length ? `SMOKE FAILED\n${errors.join('\n')}` : `SMOKE OK: page shows (${n} blocks)`);
      app.exit(errors.length ? 1 : 0);
    }, 6000));
  }
  win.on('closed', () => { if (widget && !widget.isDestroyed()) widget.destroy(); });
  if (STARTED_HIDDEN) win.once('ready-to-show', () => { win.showInactive(); win.minimize(); });

  // While running from source (npm start), write problems to daybook-debug.log in the project folder.
  if (!app.isPackaged) {
    const log = (...a) => { try { fs.appendFileSync(path.join(__dirname, 'daybook-debug.log'), `[${new Date().toISOString()}] ${a.join(' ')}\n`); } catch {} };
    log('start', app.getVersion(), process.versions.electron, process.platform);
    win.webContents.on('console-message', (e, level, message, line, sourceId) => {
      const lv = typeof level === 'number' ? level : (e && e.level);
      const msg = message || (e && e.message); const src = sourceId || (e && e.sourceId); const ln = line || (e && e.lineNumber);
      if (lv === 'error' || lv === 'warning' || lv >= 2) log('console', lv, msg, src ? `${src}:${ln}` : '');
    });
    win.webContents.on('did-fail-load', (_e, code, desc, url) => log('did-fail-load', code, desc, url));
    win.webContents.on('render-process-gone', (_e, d) => log('render-process-gone', JSON.stringify(d)));
    win.webContents.on('preload-error', (_e, p, err) => log('preload-error', p, err && err.stack));
    win.webContents.on('did-finish-load', () => log('loaded'));
    process.on('uncaughtException', (err) => log('main-error', err && err.stack));
  }

  // Links open in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//i.test(url)) shell.openExternal(url); }
  });
}

// Deny camera, mic, location etc. by default.
app.on('web-contents-created', (_e, contents) => {
  contents.session.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'clipboard-sanitized-write'));
  contents.session.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write');
  contents.on('will-attach-webview', (e) => e.preventDefault());
});

app.whenReady().then(() => {
  loadLock();
  encryptOldFiles();
  if (process.platform === 'win32') app.setAppUserModelId('app.daybook.diary');
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }
  ]) : null);
  createWindow();
  if (widgetPrefs().on) openWidget();
  setTimeout(() => checkForUpdates(false), 4000);
  setInterval(() => checkForUpdates(false), 6 * 60 * 60 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---------- IPC helpers ----------
const INDEX_URL = pathToFileURL(INDEX).href;
function fromApp(event) {
  const url = String((event.senderFrame && event.senderFrame.url) || '').split('#')[0].split('?')[0];
  return url === INDEX_URL;
}
// While Yliop is locked with a PIN, only these channels answer: the diary, the session and the
// Google tokens stay closed until the PIN is right.
const OPEN_WHEN_LOCKED = /^(lock:|app:info|update:|autostart:get|widget:get|widget:set|notify:show)/;
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!fromApp(event)) throw new Error('Blocked IPC sender');
    if (isLocked() && !OPEN_WHEN_LOCKED.test(channel)) throw new Error('Yliop is locked');
    return fn(event, ...args);
  });
}
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}
// ---------- Encryption at rest ----------
// The diary and its daily backups are encrypted with the Windows account (DPAPI via safeStorage):
// someone who copies the files, or uses another Windows account, can't read them.
const ENC_MAGIC = 'YLIOP-ENC1:';
const canEncrypt = () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } };
const seal = (text) => (canEncrypt() ? ENC_MAGIC + safeStorage.encryptString(text).toString('base64') : text);
const unseal = (raw) => (raw.startsWith(ENC_MAGIC) ? safeStorage.decryptString(Buffer.from(raw.slice(ENC_MAGIC.length), 'base64')) : raw);
const sealed = (file) => { try { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(ENC_MAGIC.length); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); return b.toString('utf8') === ENC_MAGIC; } catch { return false; } };

function dailyBackup(text) {
  try {
    fs.mkdirSync(BACKUP_DIR(), { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const file = path.join(BACKUP_DIR(), `daybook-${day}.json`);
    let made = false;
    try { fs.writeFileSync(file, seal(text), { encoding: 'utf8', flag: 'wx' }); made = true; } catch (e) { if (e.code !== 'EEXIST') throw e; } // one step: no gap between "is it there?" and writing
    if (made) {
      const all = fs.readdirSync(BACKUP_DIR()).filter(f => f.endsWith('.json')).sort();
      while (all.length > 14) fs.unlinkSync(path.join(BACKUP_DIR(), all.shift()));
    }
  } catch { /* backups are best effort */ }
}
// Diaries and backups written before encryption existed are encrypted in place, once.
function encryptOldFiles() {
  if (!canEncrypt()) return;
  const files = [DATA_FILE()];
  try { for (const f of fs.readdirSync(BACKUP_DIR())) if (f.endsWith('.json')) files.push(path.join(BACKUP_DIR(), f)); } catch {}
  for (const f of files) {
    try { if (!fs.existsSync(f) || sealed(f)) continue; const text = fs.readFileSync(f, 'utf8'); JSON.parse(text); writeAtomic(f, seal(text)); } catch { /* leave it */ }
  }
}

// ---------- Several Yliop accounts on one computer ----------
// Each account keeps its own diary, sign-in, Google accounts, backups and attachments. The account
// in use has its files in the usual place; the others wait in profiles/<user id>/. Switching moves
// the two sets of files (a rename on the same disk, nothing is copied or rewritten) and reloads the
// window, so each account stays signed in and nobody types a password to switch.
const PROFILE_DIR = () => path.join(app.getPath('userData'), 'profiles');
const PROFILES_FILE = () => path.join(app.getPath('userData'), 'profiles.bin');
const PROFILE_FILES = ['daybook-data.json', 'session.bin', 'google.bin', 'backups', 'attachments'];
const KEY_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|local)$/;
let switching = false;
function readProfiles() {
  try { const o = JSON.parse(unseal(fs.readFileSync(PROFILES_FILE(), 'utf8'))); if (o && Array.isArray(o.list)) return o; } catch {}
  return { active: null, list: [] };
}
const writeProfiles = (o) => writeAtomic(PROFILES_FILE(), seal(JSON.stringify(o)));
const cut = (v, n) => String(v || '').slice(0, n);
handle('profiles:list', () => { const o = readProfiles(); return { active: o.active, list: o.list.map(x => ({ key: x.key, email: x.email, name: x.name })) }; });
// The account signed in right now says who it is, so it can be switched back to later.
handle('profiles:register', (_e, who) => {
  if (!who || !KEY_RE.test(String(who.key)) || who.key === 'local') return false;
  const o = readProfiles(), e = { key: who.key, email: cut(who.email, 320), name: cut(who.name, 120) };
  const i = o.list.findIndex(x => x.key === e.key);
  if (i >= 0) o.list[i] = e; else o.list.push(e);
  // A diary that was in use without an account becomes this account's.
  o.list = o.list.filter(x => x.key !== 'local' || fs.existsSync(path.join(PROFILE_DIR(), 'local')));
  o.active = e.key; writeProfiles(o); return true;
});
// Signed out by hand: this diary stays here, no longer tied to that account.
handle('profiles:left', (_e, key) => {
  const o = readProfiles();
  if (o.active === key) { o.active = null; o.list = o.list.filter(x => x.key !== key); writeProfiles(o); }
  return true;
});
function moveSet(fromDir, toDir) {
  fs.mkdirSync(toDir, { recursive: true });
  for (const f of PROFILE_FILES) {
    const a = path.join(fromDir, f), b = path.join(toDir, f);
    if (!fs.existsSync(a)) continue;
    if (fs.existsSync(b)) fs.rmSync(b, { recursive: true, force: true });
    fs.renameSync(a, b);
  }
}
// key: an account in the list, or 'new' for an empty diary to sign in to another account.
handle('profiles:switch', (_e, key) => {
  key = String(key || '');
  const o = readProfiles(), cur = o.active || 'local';
  if (key !== 'new' && (!KEY_RE.test(key) || !o.list.some(x => x.key === key))) throw new Error('Unknown account');
  if (key === cur) return false;
  const home = app.getPath('userData');
  switching = true;
  try {
    // Put the current account's files away, then bring the chosen account's files in.
    moveSet(home, path.join(PROFILE_DIR(), cur));
    if (cur === 'local' && !o.list.some(x => x.key === 'local')) o.list.push({ key: 'local', email: '', name: '' });
    if (key !== 'new') { const dir = path.join(PROFILE_DIR(), key); moveSet(dir, home); fs.rmSync(dir, { recursive: true, force: true }); }
    if (key === 'local') o.list = o.list.filter(x => x.key !== 'local');
    o.active = key === 'new' || key === 'local' ? null : key;
    writeProfiles(o);
  } catch (e) { switching = false; throw e; }
  google.reset();
  if (win && !win.isDestroyed()) {
    win.webContents.once('did-finish-load', () => { switching = false; });
    win.webContents.reloadIgnoringCache();
  } else switching = false;
  return true;
});
// Removes a waiting account (not the one in use) from this computer. Its diary stays in the cloud.
handle('profiles:forget', (_e, key) => {
  const o = readProfiles();
  if (!KEY_RE.test(String(key)) || key === o.active) return false;
  try { fs.rmSync(path.join(PROFILE_DIR(), key), { recursive: true, force: true }); } catch {}
  o.list = o.list.filter(x => x.key !== key); writeProfiles(o); return true;
});

// ---------- Local data ----------
handle('store:load', () => {
  if (!fs.existsSync(DATA_FILE())) return null;
  try { return JSON.parse(unseal(fs.readFileSync(DATA_FILE(), 'utf8'))); }
  catch {
    // Never overwrite a diary we can't read (another Windows account, a damaged file): put it aside.
    try { fs.renameSync(DATA_FILE(), DATA_FILE().replace(/\.json$/, `.unreadable-${Date.now()}.json`)); } catch {}
    return null;
  }
});
handle('store:save', (_e, data) => {
  if (switching) throw new Error('Switching accounts');
  const text = JSON.stringify(data);
  if (text.length > 200 * 1024 * 1024) throw new Error('Data too large');
  writeAtomic(DATA_FILE(), seal(text));
  dailyBackup(text);
  return true;
});

// Session (Supabase refresh token) is encrypted with the OS keychain when available.
handle('session:get', () => {
  try {
    const buf = fs.readFileSync(SESSION_FILE());
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
    return JSON.parse(text);
  } catch { return null; }
});
handle('session:set', (_e, session) => {
  const text = JSON.stringify(session || null);
  if (!canEncrypt()) return false; // without the Windows keychain the sign-in is kept for this run only
  fs.writeFileSync(SESSION_FILE(), safeStorage.encryptString(text));
  return true;
});
// A reset asked from this computer: { email, at }. Kept sealed for 2 hours.
const RECOVERY_FILE = () => path.join(app.getPath('userData'), 'recovery.bin');
const RECOVERY_MS = 2 * 60 * 60 * 1000;
handle('auth:recoveryStart', (_e, email) => {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || em.length > 254) return false;
  writeAtomic(RECOVERY_FILE(), seal(JSON.stringify({ email: em, at: Date.now() }))); return true;
});
handle('auth:recoveryGet', () => {
  try { const o = JSON.parse(unseal(fs.readFileSync(RECOVERY_FILE(), 'utf8'))); if (o && o.email && Date.now() - o.at < RECOVERY_MS) return { email: o.email }; } catch {}
  return null;
});
handle('auth:recoveryEnd', () => { try { fs.unlinkSync(RECOVERY_FILE()); } catch {} authLink = null; return true; });
handle('auth:takeLink', () => { const l = authLink; authLink = null; return l; });
handle('session:clear', () => { try { fs.unlinkSync(SESSION_FILE()); } catch {} return true; });

// ---------- Files ----------
const SAFE_EXT = /\.(json|csv|png|svg|pdf|txt|xlsx)$/i;
function cleanName(name) { return String(name || 'file').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120); }

// payload: { name, data, encoding: 'utf8' | 'base64' }
handle('file:save', async (_e, payload) => {
  const name = cleanName(payload.name);
  if (!SAFE_EXT.test(name)) throw new Error('File type not allowed');
  const ext = path.extname(name).slice(1);
  const res = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), name),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  });
  if (res.canceled || !res.filePath) return null;
  fs.writeFileSync(res.filePath, Buffer.from(payload.data, payload.encoding === 'base64' ? 'base64' : 'utf8'));
  return res.filePath;
});

// files: [{ name, data, encoding }] — written into a folder the person picks.
handle('file:saveMany', async (_e, files, folderName) => {
  const res = await dialog.showOpenDialog(win, { title: 'Choose where to save', properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const dir = path.join(res.filePaths[0], cleanName(folderName || 'Yliop stickers'));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of files.slice(0, 500)) {
    const name = cleanName(f.name);
    if (!SAFE_EXT.test(name)) continue;
    fs.writeFileSync(path.join(dir, name), Buffer.from(f.data, f.encoding === 'base64' ? 'base64' : 'utf8'));
  }
  shell.openPath(dir);
  return dir;
});

// "Save a copy" with a password: AES-256-GCM, key from the password with scrypt.
const crypto = require('crypto');
const KDF = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
function protect(text, password) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(password), salt, 32, KDF);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return JSON.stringify({ app: 'Yliop', protected: 1, kdf: 'scrypt', N: KDF.N, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
}
function unprotect(o, password) {
  const key = crypto.scryptSync(String(password), Buffer.from(o.salt, 'base64'), 32, Object.assign({}, KDF, { N: Number(o.N) || KDF.N }));
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(o.iv, 'base64'));
  d.setAuthTag(Buffer.from(o.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(o.data, 'base64')), d.final()]).toString('utf8');
}
handle('file:saveCopy', async (_e, { name, data, password }) => {
  const res = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), cleanName(name || 'Yliop.json')), filters: [{ name: 'Yliop', extensions: ['json'] }] });
  if (res.canceled || !res.filePath) return null;
  fs.writeFileSync(res.filePath, password ? protect(String(data), password) : String(data), 'utf8');
  return res.filePath;
});
// Opens a copy: plain, protected with a password (asks the page for it), or one of this PC's
// encrypted daily backups.
let pendingCopy = null;
handle('file:openJson', async () => {
  const res = await dialog.showOpenDialog(win, { filters: [{ name: 'Yliop backup', extensions: ['json'] }], properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const raw = fs.readFileSync(res.filePaths[0], 'utf8');
  if (raw.startsWith(ENC_MAGIC)) return JSON.parse(unseal(raw));
  const o = JSON.parse(raw);
  if (o && o.protected) { pendingCopy = o; return { needsPassword: true }; }
  return o;
});
handle('file:unlockCopy', (_e, password) => {
  if (!pendingCopy) return null;
  try { const o = JSON.parse(unprotect(pendingCopy, password)); pendingCopy = null; return o; }
  catch { return { wrongPassword: true }; }
});

// Copies the bundled Excel / Google Sheets workbook to where the person wants it.
handle('file:saveWorkbook', async (_e, lang) => {
  const lg = ['en', 'pt', 'cs'].includes(lang) ? lang : 'en';
  const src = app.isPackaged
    ? path.join(process.resourcesPath, 'templates', `Daybook-Tables-${lg}.xlsx`)
    : path.join(__dirname, 'templates', `Daybook-Tables-${lg}.xlsx`);
  const res = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), 'Yliop-Tables.xlsx'),
    filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }]
  });
  if (res.canceled || !res.filePath) return null;
  fs.copyFileSync(src, res.filePath);
  return res.filePath;
});

handle('file:openBackups', () => { fs.mkdirSync(BACKUP_DIR(), { recursive: true }); shell.openPath(BACKUP_DIR()); return true; });

// ---------- Printing ----------
handle('print:page', () => new Promise((resolve) => {
  win.webContents.print({ printBackground: true, pageSize: 'A4' }, (ok) => resolve(ok));
}));
handle('print:pdf', async (_e, name) => {
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
  const res = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), cleanName(name || 'Yliop') + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (res.canceled || !res.filePath) return null;
  fs.writeFileSync(res.filePath, pdf);
  return res.filePath;
});

handle('shell:open', (_e, url) => { if (/^https:\/\//i.test(String(url))) shell.openExternal(url); return true; });
handle('app:info', () => ({ version: app.getVersion(), platform: process.platform }));

// ---------- PIN lock ----------
// Optional. The PIN is never stored: only a scrypt hash, itself encrypted with the Windows account.
// Wrong PINs make you wait longer and longer (also across restarts).
const LOCK_FILE = () => path.join(app.getPath('userData'), 'lock.bin');
let lockCfg = null, unlocked = false;
function readLock() {
  try { const o = JSON.parse(unseal(fs.readFileSync(LOCK_FILE(), 'utf8'))); return o && o.hash ? o : null; } catch { return null; }
}
function writeLock(o) { writeAtomic(LOCK_FILE(), seal(JSON.stringify(o))); }
function loadLock() { lockCfg = readLock(); unlocked = !lockCfg; }
function isLocked() { return !!lockCfg && !unlocked; }
const pinOk = (pin) => /^\d{4,12}$/.test(String(pin || ''));
function hashPin(pin, salt) { return crypto.scryptSync(String(pin), salt, 32, KDF); }
function checkPin(pin) {
  if (!lockCfg || !pinOk(pin)) return false;
  const h = hashPin(pin, Buffer.from(lockCfg.salt, 'base64'));
  return crypto.timingSafeEqual(h, Buffer.from(lockCfg.hash, 'base64'));
}
const waitFor = (fails) => (fails < 5 ? 0 : Math.min(3600e3, 30e3 * 2 ** (fails - 5)));
function lockStatus() {
  const waitMs = lockCfg ? Math.max(0, (lockCfg.until || 0) - Date.now()) : 0;
  return { enabled: !!lockCfg, locked: isLocked(), minutes: lockCfg ? lockCfg.minutes : 0, hide: lockCfg ? lockCfg.hide !== false : true, waitMs, encrypted: canEncrypt() };
}
handle('lock:status', () => lockStatus());
handle('lock:verify', (_e, pin) => {
  if (!lockCfg) return { ok: true };
  const st = lockStatus(); if (st.waitMs > 0) return { ok: false, waitMs: st.waitMs };
  if (checkPin(pin)) { unlocked = true; if (lockCfg.fails) { lockCfg.fails = 0; lockCfg.until = 0; writeLock(lockCfg); } return { ok: true }; }
  lockCfg.fails = (lockCfg.fails || 0) + 1; lockCfg.until = Date.now() + waitFor(lockCfg.fails); writeLock(lockCfg);
  return { ok: false, waitMs: waitFor(lockCfg.fails), left: Math.max(0, 5 - lockCfg.fails) };
});
handle('lock:set', (_e, o = {}) => {
  if (isLocked()) throw new Error('Yliop is locked');
  if (lockCfg && !checkPin(o.current)) return { ok: false, wrong: true };
  if (o.pin != null && !pinOk(o.pin)) return { ok: false, bad: true };
  const minutes = [0, 1, 5, 15, 30, 60].includes(Number(o.minutes)) ? Number(o.minutes) : 5;
  const next = Object.assign({}, lockCfg || {}, { minutes, hide: o.hide !== false, fails: 0, until: 0 });
  if (o.pin != null) { const salt = crypto.randomBytes(16); next.salt = salt.toString('base64'); next.hash = hashPin(o.pin, salt).toString('base64'); }
  if (!next.hash) return { ok: false, bad: true };
  writeLock(next); lockCfg = next; unlocked = true;
  return { ok: true };
});
handle('lock:off', (_e, current) => {
  if (!lockCfg) return { ok: true };
  if (!checkPin(current)) return { ok: false, wrong: true };
  try { fs.unlinkSync(LOCK_FILE()); } catch {}
  lockCfg = null; unlocked = true; return { ok: true };
});
handle('lock:lock', () => { if (lockCfg) unlocked = false; if (!(widgetFeed && widgetFeed.locked)) widgetFeed = { locked: true }; if (widget && !widget.isDestroyed()) widget.webContents.send('widget:feed', widgetFeed); return true; });
// Forgot the PIN: remove everything Yliop keeps on this PC (the diary comes back from the cloud
// after signing in again). Nothing is opened without the PIN.
handle('lock:reset', () => {
  for (const f of [DATA_FILE(), SESSION_FILE(), LOCK_FILE(), RECOVERY_FILE(), path.join(app.getPath('userData'), 'google.bin')]) { try { fs.unlinkSync(f); } catch {} }
  try { fs.rmSync(BACKUP_DIR(), { recursive: true, force: true }); } catch {}
  try { fs.rmSync(PROFILE_DIR(), { recursive: true, force: true }); fs.unlinkSync(PROFILES_FILE()); } catch {}
  app.relaunch(); app.exit(0);
  return true;
});

// ---------- Reminders ----------
// A computer notification (payment reminders). Clicking it brings Yliop to the front on that page.
const clip = (v, n) => String(v || '').slice(0, n);
handle('notify:show', (_e, o) => {
  if (!Notification.isSupported()) return false;
  const hash = /^[a-z]{2,20}$/.test(String(o && o.hash)) ? o.hash : 'today';
  const n = new Notification({ title: clip(o && o.title, 120), body: clip(o && o.body, 300), icon: path.join(__dirname, 'build', 'icon.png') });
  n.on('click', () => showWindow(hash));
  n.show();
  return true;
});
// ---------- Desktop widget ----------
// A small window on the desktop with what comes next (payments, events, tasks). The main window
// works out the list (it has the diary and the language) and sends it here; the widget only shows it.
const WIDGET_HTML = path.join(__dirname, 'src', 'widget.html');
const WIDGET_URL = pathToFileURL(WIDGET_HTML).href;
const WIDGET_FILE = () => path.join(app.getPath('userData'), 'widget.json');
let widget = null, widgetFeed = null;
function widgetPrefs() { try { return JSON.parse(fs.readFileSync(WIDGET_FILE(), 'utf8')) || {}; } catch { return {}; } }
function saveWidgetPrefs(patch) { const p = Object.assign(widgetPrefs(), patch); try { writeAtomic(WIDGET_FILE(), JSON.stringify(p)); } catch {} return p; }
function openWidget() {
  if (widget && !widget.isDestroyed()) { widget.showInactive(); return; }
  const p = widgetPrefs(), W = 350, H = 480;
  const area = screen.getPrimaryDisplay().workArea;
  let x = Number.isFinite(p.x) ? p.x : area.x + area.width - W - 24, y = Number.isFinite(p.y) ? p.y : area.y + 24;
  // Back on screen if the monitor it was on is gone.
  const on = screen.getAllDisplays().some(d => x >= d.workArea.x - W / 2 && x < d.workArea.x + d.workArea.width - W / 2 && y >= d.workArea.y - 10 && y < d.workArea.y + d.workArea.height - 60);
  if (!on) { x = area.x + area.width - W - 24; y = area.y + 24; }
  widget = new BrowserWindow({
    x, y, width: W, height: H, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: !!p.top, show: false, title: 'Yliop', backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'widget-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  widget.loadFile(WIDGET_HTML);
  widget.once('ready-to-show', () => { widget.showInactive(); if (widgetFeed) widget.webContents.send('widget:feed', widgetFeed); });
  // Transparent windows can't be resized on Windows, so the widget has a fixed size and is moved by its top bar.
  const keep = () => { if (widget && !widget.isDestroyed()) { const b = widget.getBounds(); saveWidgetPrefs({ x: b.x, y: b.y }); } };
  widget.on('moved', keep);
  widget.on('closed', () => { widget = null; });
  widget.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  widget.webContents.on('will-navigate', (e) => e.preventDefault());
}
function closeWidget() { if (widget && !widget.isDestroyed()) widget.destroy(); widget = null; }
handle('widget:get', () => { const p = widgetPrefs(); return { on: !!p.on, top: !!p.top }; });
handle('widget:set', (_e, o) => {
  const p = saveWidgetPrefs({ on: !!(o && o.on), top: !!(o && o.top) });
  if (p.on) { openWidget(); if (widget) widget.setAlwaysOnTop(!!p.top); } else closeWidget();
  return { on: p.on, top: p.top };
});
handle('widget:feed', (_e, feed) => {
  widgetFeed = isLocked() ? { locked: true } : JSON.parse(JSON.stringify(feed || {})); // plain data only
  if (widget && !widget.isDestroyed()) widget.webContents.send('widget:feed', widgetFeed);
  return true;
});
// From the widget itself (its own page, its own small API).
function fromWidget(event) { return String((event.senderFrame && event.senderFrame.url) || '').split('#')[0].split('?')[0] === WIDGET_URL; }
ipcMain.handle('widgetwin:ready', (event) => { if (!fromWidget(event)) throw new Error('Blocked IPC sender'); return widgetFeed; });
ipcMain.handle('widgetwin:open', (event, o) => {
  if (!fromWidget(event)) throw new Error('Blocked IPC sender');
  const hash = /^[a-z]{2,20}$/.test(String(o && o.hash)) ? o.hash : 'today';
  const a = o && o.action && o.action.type === 'pay' ? { type: 'pay', w: clip(o.action.w, 60), b: clip(o.action.b, 60), k: clip(o.action.k, 12) } : null;
  showWindow(hash, a);
  return true;
});
ipcMain.handle('widgetwin:hide', (event) => { if (!fromWidget(event)) throw new Error('Blocked IPC sender'); saveWidgetPrefs({ on: false }); closeWidget(); if (win && !win.isDestroyed()) win.webContents.send('widget:changed'); return true; });

// Open Yliop (minimised) when the person signs in to Windows, so reminders reach them.
handle('autostart:get', () => app.isPackaged ? app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin : false);
handle('autostart:set', (_e, on) => {
  if (!app.isPackaged) return false;
  app.setLoginItemSettings({ openAtLogin: !!on, args: ['--hidden'] });
  return !!on;
});

// ---------- Updates (GitHub Releases: github.com/Raidex81/daybook) ----------
// Windows: electron-updater downloads the new version in the background and installs it on restart.
// macOS builds are unsigned, so (like Riftgate) the app only tells the person a new version exists
// and links to the release page to download the new .dmg.
const RELEASES = 'https://github.com/Raidex81/daybook/releases/latest';
let updateState = { state: 'idle', version: null };
function sendUpdate(patch) {
  updateState = Object.assign({}, updateState, patch);
  if (win && !win.isDestroyed()) win.webContents.send('update:status', updateState);
}
const newer = (a, b) => { const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
// A release whose files are still uploading, or no internet, is not something the person can fix.
function friendlyError(e) {
  const m = String(e && e.message || e);
  if (/latest(-mac)?\.yml|404/i.test(m)) return { state: 'pending' };
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|net::ERR_/i.test(m)) return { state: 'offline' };
  return { state: 'error', message: m.split('\n')[0].slice(0, 160) };
}
let autoUpdater = null;
function getUpdater() {
  if (autoUpdater || process.platform !== 'win32') return autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => sendUpdate({ state: 'checking' }));
    autoUpdater.on('update-available', (i) => sendUpdate({ state: 'downloading', version: i.version, percent: 0 }));
    autoUpdater.on('update-not-available', () => sendUpdate({ state: 'latest' }));
    autoUpdater.on('download-progress', (p) => sendUpdate({ state: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => sendUpdate({ state: 'ready', version: i.version }));
    autoUpdater.on('error', (e) => sendUpdate(friendlyError(e)));
  } catch (e) { autoUpdater = null; }
  return autoUpdater;
}
async function checkForUpdates(manual) {
  if (!app.isPackaged) { if (manual) sendUpdate({ state: 'dev' }); return updateState; }
  if (process.platform === 'win32') {
    const u = getUpdater();
    if (u) { try { await u.checkForUpdates(); } catch (e) { sendUpdate(friendlyError(e)); } }
    return updateState;
  }
  try {
    sendUpdate({ state: 'checking' });
    const res = await net.fetch('https://api.github.com/repos/Raidex81/daybook/releases/latest', { headers: { 'User-Agent': 'Yliop', Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error('GitHub ' + res.status);
    const rel = await res.json();
    if (newer(rel.tag_name, app.getVersion())) sendUpdate({ state: 'manual', version: String(rel.tag_name).replace(/^v/, ''), url: RELEASES });
    else sendUpdate({ state: 'latest' });
  } catch (e) { sendUpdate(friendlyError(e)); }
  return updateState;
}
handle('update:check', () => checkForUpdates(true));
handle('update:get', () => updateState);
// quitAndInstall(isSilent, isForceRunAfter): silent, so the installer's own window never appears and
// nobody has to click through it again; then Yliop opens by itself on the new version (same as Riftgate).
// If the person never clicks, electron-updater installs it silently when Yliop is closed.
handle('update:install', () => { if (autoUpdater && updateState.state === 'ready') setImmediate(() => autoUpdater.quitAndInstall(true, true)); else shell.openExternal(RELEASES); return true; });

// ---------- Google Calendar ----------
const google = require('./google');
handle('gcal:status', () => google.status());
handle('gcal:connect', (_e, pageText) => google.connect(pageText || { ok: 'Yliop is connected to Google Calendar. You can close this tab.', fail: 'Google sign-in did not finish. Go back to Yliop and try again.' }));
handle('gcal:disconnect', (_e, acct) => google.disconnect(acct ? String(acct) : ''));
// Every calendar call names its Google account (email); none means the main account.
const gAcct = (a) => (typeof a === 'string' && a.length <= 320 ? a : '');
handle('gcal:calendars', (_e, acct) => google.calendars(gAcct(acct)));
handle('gcal:list', (_e, acct, calId, timeMin, timeMax) => google.listEvents(gAcct(acct), calId, timeMin, timeMax));
handle('gcal:insert', (_e, acct, calId, ev) => google.insertEvent(gAcct(acct), calId, ev));
handle('gcal:patch', (_e, acct, calId, id, ev) => google.patchEvent(gAcct(acct), calId, id, ev));
handle('gcal:delete', (_e, acct, calId, id) => google.deleteEvent(gAcct(acct), calId, id));
handle('gcal:upload', (_e, acct, rel, name, mime) => { const f = attPath(rel); if (!f || !fs.existsSync(f)) throw new Error('File not found.'); return google.uploadFile(gAcct(acct), f, cleanName(name), String(mime || '')); });

// ---------- Attachments on plans ----------
// Files the person adds are copied into Yliop's own folder, so moving or deleting the original
// does not break the plan. Plans only keep the relative name ("<id>-<file name>").
const MAX_ATT = 25 * 1024 * 1024;
const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', txt: 'text/plain', csv: 'text/csv',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', zip: 'application/zip' };
// Never keep or open programs or scripts as attachments.
const BLOCKED_EXT = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|jse|wsf|lnk|reg|dll|app|sh|command|pkg|dmg|jar|hta|cpl)$/i;
function attPath(rel) {
  const name = String(rel || '');
  if (!/^[a-z0-9]{6,20}-[^\\/]+$/i.test(name) || name.includes('..')) return null;
  const f = path.join(ATT_DIR(), name);
  return path.dirname(f) === ATT_DIR() ? f : null;
}
handle('att:pick', async () => {
  const res = await dialog.showOpenDialog(win, { title: 'Add files', properties: ['openFile', 'multiSelections'] });
  if (res.canceled) return { files: [], skipped: [] };
  fs.mkdirSync(ATT_DIR(), { recursive: true });
  const files = [], skipped = [];
  for (const src of res.filePaths.slice(0, 10)) {
    const name = cleanName(path.basename(src));
    let size = 0; try { size = fs.statSync(src).size; } catch { skipped.push(name); continue; }
    if (BLOCKED_EXT.test(name) || size > MAX_ATT) { skipped.push(name); continue; }
    const id = require('crypto').randomBytes(6).toString('hex');
    const rel = `${id}-${name}`;
    fs.copyFileSync(src, path.join(ATT_DIR(), rel));
    const ext = (name.split('.').pop() || '').toLowerCase();
    files.push({ id, name, size, mime: MIME[ext] || '', local: rel });
  }
  return { files, skipped };
});
handle('att:open', async (_e, rel) => {
  const f = attPath(rel);
  if (!f || !fs.existsSync(f) || BLOCKED_EXT.test(f)) return false;
  const err = await shell.openPath(f);
  return !err;
});
handle('att:remove', (_e, rel) => { const f = attPath(rel); if (f) { try { fs.unlinkSync(f); } catch {} } return true; });
handle('att:has', (_e, rel) => { const f = attPath(rel); return !!(f && fs.existsSync(f)); });
