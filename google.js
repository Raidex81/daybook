// Google Calendar connection for Yliop (runs in the main process).
// OAuth 2.0 for installed apps: the person signs in in their own browser, Google redirects to a
// one-time local address (127.0.0.1), and Yliop keeps only the refresh tokens, encrypted with the
// system keychain. Calendar calls go straight from this process to Google's API.
// Several Google accounts can be connected at once (work, personal, a project…); every call names
// the account it is for by its email. The first account connected is the main one.
'use strict';
const { shell, safeStorage, net, app } = require('electron');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  // Only the files Yliop itself uploads (attachments on plans) — never the rest of the person's Drive.
  'https://www.googleapis.com/auth/drive.file',
  'openid', 'email'
];
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_FILE = () => path.join(app.getPath('userData'), 'google.bin');

function readConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'google.config.json'), 'utf8'));
    return c.clientId && c.clientSecret ? c : null;
  } catch { return null; }
}
// google.bin holds { accounts: [{ email, refresh_token, access_token, expires_at, scope }] }.
// Versions before 1.16 kept one account as a bare object; it is read as a list of one.
function loadAccounts() {
  try {
    const buf = fs.readFileSync(TOKEN_FILE());
    const o = JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8'));
    const list = o && Array.isArray(o.accounts) ? o.accounts : (o && o.refresh_token ? [o] : []);
    return list.filter(a => a && a.refresh_token);
  } catch { return []; }
}
function saveAccounts() {
  if (!accounts.length) { try { fs.unlinkSync(TOKEN_FILE()); } catch {} return; }
  const text = JSON.stringify({ accounts });
  fs.writeFileSync(TOKEN_FILE(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, 'utf8'));
}
let accounts = null;
const all = () => (accounts || (accounts = loadAccounts()));
const norm = (e) => String(e || '').trim().toLowerCase();
// The account a call is for: the one with this email, or the main (first) one.
function account(email) {
  const list = all();
  const a = email ? list.find(x => norm(x.email) === norm(email)) : list[0];
  if (!a) throw Object.assign(new Error(email ? 'This Google account is not connected.' : 'Not connected to Google Calendar.'), { code: 'not_connected' });
  return a;
}
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function tokenRequest(params) {
  const res = await net.fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(json.error_description || json.error || ('Google ' + res.status)); e.code = json.error; throw e; }
  return json;
}

function status() {
  const cfg = readConfig(), list = all();
  const acc = list.map(a => ({ email: a.email || '', files: /drive\.file/.test(a.scope || '') }));
  return { configured: !!cfg, connected: list.length > 0, email: acc[0] ? acc[0].email : '', files: !!(acc[0] && acc[0].files), accounts: acc };
}

// Opens Google sign-in in the default browser and waits (up to 5 minutes) for the redirect.
function connect(pageText) {
  const cfg = readConfig();
  if (!cfg) return Promise.reject(new Error('Google Calendar is not set up in this copy of Yliop (google.config.json).'));
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><meta charset="utf-8"><title>Yliop</title><body style="font:18px system-ui;display:grid;place-items:center;height:90vh;background:#f3f5f9;color:#151a24"><div style="text-align:center"><div style="font-size:48px">${ok ? '✓' : '✕'}</div><p>${ok ? pageText.ok : pageText.fail}</p></div></body>`);
      clearTimeout(timer); server.close();
      if (!ok) { reject(new Error(u.searchParams.get('error') || 'Sign-in was cancelled.')); return; }
      try {
        const port = server.address() ? server.address().port : redirectPort;
        const t = await tokenRequest({ code: u.searchParams.get('code'), client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: `http://127.0.0.1:${redirectPort}/callback`, grant_type: 'authorization_code', code_verifier: verifier });
        let email = '';
        try { if (t.id_token) email = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64').toString('utf8')).email || ''; } catch {}
        const fresh = { refresh_token: t.refresh_token, access_token: t.access_token, expires_at: Date.now() + (t.expires_in - 60) * 1000, email, scope: t.scope || '' };
        // The same account signed in again replaces its old entry (and keeps its place in the list).
        const list = all(), i = list.findIndex(a => norm(a.email) === norm(email));
        if (i >= 0) list[i] = fresh; else list.push(fresh);
        saveAccounts();
        resolve(status());
      } catch (e) { reject(e); }
    });
    let redirectPort = 0;
    const timer = setTimeout(() => { server.close(); reject(new Error('Google sign-in timed out. Try again.')); }, 5 * 60 * 1000);
    server.listen(0, '127.0.0.1', () => {
      redirectPort = server.address().port;
      const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: cfg.clientId, redirect_uri: `http://127.0.0.1:${redirectPort}/callback`, response_type: 'code',
        scope: SCOPES.join(' '), code_challenge: challenge, code_challenge_method: 'S256',
        access_type: 'offline', prompt: 'consent select_account', state
      }).toString();
      shell.openExternal(url);
    });
  });
}

// Disconnects one account (by email), or every account when no email is given.
async function disconnect(email) {
  const list = all();
  const gone = email ? list.filter(a => norm(a.email) === norm(email)) : list.slice();
  for (const a of gone) {
    try { await net.fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(a.refresh_token), { method: 'POST' }); } catch {}
  }
  accounts = list.filter(a => !gone.includes(a));
  saveAccounts();
  return status();
}

// One renewal per account at a time.
const renewing = new Map();
async function accessToken(email) {
  const a = account(email);
  if (a.access_token && Date.now() < a.expires_at) return a.access_token;
  if (renewing.has(a)) return renewing.get(a);
  const cfg = readConfig();
  const job = (async () => {
    try {
      const t = await tokenRequest({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: a.refresh_token, grant_type: 'refresh_token' });
      a.access_token = t.access_token; a.expires_at = Date.now() + (t.expires_in - 60) * 1000;
      saveAccounts();
      return a.access_token;
    } catch (e) {
      if (e.code === 'invalid_grant') { accounts = all().filter(x => x !== a); saveAccounts(); e.code = 'reconnect'; e.message = `Google asked ${a.email || 'this account'} to sign in again.`; }
      throw e;
    } finally { renewing.delete(a); }
  })();
  renewing.set(a, job);
  return job;
}

async function call(acct, method, url, body) {
  const tok = await accessToken(acct);
  const res = await net.fetch(url, { method, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204 || res.status === 410) return null; // deleted / already gone
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error((json.error && json.error.message) || ('Google ' + res.status)); e.status = res.status; throw e; }
  return json;
}
const cal = (id) => encodeURIComponent(id || 'primary');

async function calendars(acct) {
  const r = await call(acct, 'GET', `${API}/users/me/calendarList?minAccessRole=writer&maxResults=100`);
  return (r.items || []).map(c => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, color: c.backgroundColor }));
}
async function listEvents(acct, calendarId, timeMin, timeMax) {
  const out = []; let pageToken = '';
  for (let guard = 0; guard < 20; guard++) {
    const q = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', showDeleted: 'true', maxResults: '2500', orderBy: 'startTime' });
    if (pageToken) q.set('pageToken', pageToken);
    const r = await call(acct, 'GET', `${API}/calendars/${cal(calendarId)}/events?${q}`);
    out.push(...(r.items || []));
    if (!r.nextPageToken) break; pageToken = r.nextPageToken;
  }
  return out.map(e => ({
    id: e.id, status: e.status, updated: e.updated, summary: e.summary || '', description: e.description || '', start: e.start || {}, end: e.end || {}, recurringEventId: e.recurringEventId || '',
    attachments: (e.attachments || []).filter(a => /^https:\/\//i.test(a.fileUrl || '')).map(a => ({ url: a.fileUrl, name: a.title || 'File', mime: a.mimeType || '', driveId: a.fileId || '' }))
  }));
}
// supportsAttachments lets Yliop add and remove files on an event without Google dropping them.
const insertEvent = (acct, calendarId, ev) => call(acct, 'POST', `${API}/calendars/${cal(calendarId)}/events?supportsAttachments=true`, ev);
const patchEvent = (acct, calendarId, id, ev) => call(acct, 'PATCH', `${API}/calendars/${cal(calendarId)}/events/${encodeURIComponent(id)}?supportsAttachments=true`, ev);

// Uploads one file into the person's Google Drive (only visible to Yliop through drive.file) and
// returns the link Google Calendar uses for event attachments.
async function uploadFile(acct, filePath, name, mime) {
  if (!/drive\.file/.test(account(acct).scope || '')) throw Object.assign(new Error('Reconnect Google Calendar to send attachments.'), { code: 'no_files_scope' });
  const tok = await accessToken(acct);
  const boundary = 'yliop' + crypto.randomBytes(12).toString('hex');
  const meta = JSON.stringify({ name, mimeType: mime || 'application/octet-stream' });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`),
    fs.readFileSync(filePath),
    Buffer.from(`\r\n--${boundary}--`)
  ]);
  const res = await net.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,mimeType,name', {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': `multipart/related; boundary=${boundary}` }, body
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error((json.error && json.error.message) || ('Google Drive ' + res.status)); e.status = res.status; throw e; }
  return { driveId: json.id, url: json.webViewLink || `https://drive.google.com/open?id=${json.id}`, mime: json.mimeType || mime || '' };
}
const deleteEvent = (acct, calendarId, id) => call(acct, 'DELETE', `${API}/calendars/${cal(calendarId)}/events/${encodeURIComponent(id)}`);

// After switching Yliop accounts, read the (other) account's Google sign-ins again.
const reset = () => { accounts = null; renewing.clear(); };
module.exports = { reset, status, connect, disconnect, calendars, listEvents, insertEvent, patchEvent, deleteEvent, uploadFile };
