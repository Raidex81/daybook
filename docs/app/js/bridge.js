// Yliop on the phone: the same app as on the PC, with this file in place of the PC's main
// process. It gives the page the same window.daybook API, backed by the browser:
//  - the diary and the sign-in are stored ENCRYPTED in this browser (IndexedDB). The key is a
//    non-extractable WebCrypto key that never leaves the browser; with a PIN, the key is
//    wrapped with the PIN (PBKDF2, 310 000 rounds) and nothing can be read without it;
//  - everything syncs through the same Yliop account as the PC (cloud.js, Supabase);
//  - files are downloaded / picked with the browser; notifications use the service worker.
'use strict';
(() => {
  // Never inside someone else's page (clickjacking).
  if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('Yliop cannot be framed'); }

  const VERSION = "1.14.0-3f411b0a";
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
  const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  // ---------- IndexedDB key/value ----------
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('yliop', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const out = fn(t.objectStore('kv')); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
  const kvGet = (k) => tx('readonly', s => s.get(k));
  const kvSet = (k, v) => tx('readwrite', s => s.put(v, k));
  const kvDel = (k) => tx('readwrite', s => s.delete(k));
  const kvClear = () => tx('readwrite', s => s.clear());

  // ---------- encryption ----------
  // deviceKey: made once, non-extractable, stored as a CryptoKey object (its bytes can't be read).
  async function deviceKey() {
    let k = await kvGet('deviceKey');
    if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']); await kvSet('deviceKey', k); }
    return k;
  }
  let dataKey = null; // the key that encrypts the diary right now (null while locked)
  async function seal(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
  async function unseal(key, box) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)); return JSON.parse(dec.decode(pt)); }

  // ---------- PIN lock (same rules as on the PC) ----------
  const pinOk = (pin) => /^\d{4,12}$/.test(String(pin || ''));
  const waitFor = (fails) => fails < 5 ? 0 : Math.min(3600000, 30000 * 2 ** (fails - 5));
  const ITER = 310000;
  async function pinKey(pin, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }
  // With a PIN the diary key is random and stored only wrapped with the PIN.
  async function unwrapWithPin(cfg, pin) {
    const k = await pinKey(pin, unb64(cfg.salt));
    return crypto.subtle.unwrapKey('raw', unb64(cfg.wrapped), k, { name: 'AES-GCM', iv: unb64(cfg.iv) }, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function wrapWithPin(key, pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await pinKey(pin, salt);
    const wrapped = await crypto.subtle.wrapKey('raw', key, k, { name: 'AES-GCM', iv });
    return { salt: b64(salt), iv: b64(iv), wrapped: b64(wrapped) };
  }
  let lockCfg = null, unlocked = false, booted = null;
  async function boot() {
    lockCfg = (await kvGet('lock')) || null;
    if (!lockCfg) { dataKey = await deviceKey(); unlocked = true; }
  }
  const ready = () => booted || (booted = boot());
  const isLocked = () => !!lockCfg && !unlocked;
  const status = () => ({ bio: !!(lockCfg && lockCfg.bio), enabled: !!lockCfg, locked: isLocked(), minutes: lockCfg ? lockCfg.minutes : 0, hide: lockCfg ? lockCfg.hide !== false : true, waitMs: lockCfg ? Math.max(0, (lockCfg.until || 0) - Date.now()) : 0, encrypted: true });
  const guard = () => { if (isLocked()) throw new Error('Yliop is locked'); };

  // Re-encrypt everything with a new key (PIN on / changed / off).
  async function rekey(newKey) {
    const data = await readBox('data'), sess = await readBox('session'), rec = await readBox('recovery');
    dataKey = newKey;
    if (data !== undefined) await writeBox('data', data);
    if (sess !== undefined) await writeBox('session', sess);
    if (rec !== undefined) await writeBox('recovery', rec);
  }
  async function readBox(name) { const box = await kvGet(name); if (!box) return undefined; return unseal(dataKey, box); }
  async function writeBox(name, obj) { await kvSet(name, await seal(dataKey, obj)); }

  // ---------- inside the Android app: its native helpers (downloads, notifications) ----------
  const AND = window.YliopAndroid || null;
  const waiting = new Map();
  if (AND) AND.onmessage = (e) => { try { const m = JSON.parse(e.data); const f = waiting.get(m.id); if (f) { waiting.delete(m.id); f(m); } } catch {} };
  const native = (msg) => new Promise((res) => { const id = Math.random().toString(36).slice(2); waiting.set(id, res); AND.postMessage(JSON.stringify(Object.assign({ id }, msg))); });

  // ---------- downloads / file picking ----------
  function download(name, data, type = 'application/octet-stream', base64 = false) {
    const bytes = base64 ? unb64(data) : enc.encode(String(data));
    if (AND) { let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768)); native({ t: 'save', name: String(name || 'yliop'), mime: type.split(';')[0], b64: btoa(bin) }); return name; }
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a'); a.href = url; a.download = String(name || 'yliop').replace(/[\\/:*?"<>|]+/g, '-'); a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    return name;
  }
  const pickFile = (accept) => new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept || ''; i.style.display = 'none';
    i.onchange = () => { const f = i.files && i.files[0]; i.remove(); if (!f) return res(null); const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(null); r.readAsText(f); };
    document.body.appendChild(i); i.click();
  });
  // Password-protected copies: same format as the PC (scrypt there; here PBKDF2 is marked in the file).
  async function protect(text, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
    return JSON.stringify({ app: 'Yliop', protected: 1, kdf: 'pbkdf2-sha256', iter: ITER, salt: b64(salt), iv: b64(iv), tag: b64(ct.slice(-16)), data: b64(ct.slice(0, -16)) });
  }
  let pendingCopy = null;
  async function unprotect(o, password) {
    if (o.kdf !== 'pbkdf2-sha256') throw new Error('This protected copy was saved on a PC. Open it in Yliop on the PC; on the phone your diary arrives through your account.');
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(o.salt), iterations: o.iter || ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const ct = new Uint8Array([...unb64(o.data), ...unb64(o.tag)]);
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, ct)));
  }

  // ---------- notifications (through the service worker, so they also show when the app is in the background) ----------
  async function notify(o) {
    const title = String((o && o.title) || 'Yliop').slice(0, 120), body = String((o && o.body) || '').slice(0, 300);
    const hash = /^[a-z]{2,20}$/.test(String(o && o.hash)) ? o.hash : 'today';
    if (AND) { const r = await native({ t: 'notify', title, body, hash }); return !!(r && r.ok); }
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { hash }, tag: 'yliop-' + hash + '-' + title }); return true; }
    catch { try { new Notification(title, { body, icon: 'icons/icon-192.png' }); return true; } catch { return false; } }
  }

  let upd = { state: 'idle' }, swReg = null, lastCheck = 0;
  const updCbs = new Set();
  const setUpd = (st) => { upd = st; updCbs.forEach(cb => { try { cb(upd); } catch {} }); };
  async function checkNow() { if (!swReg) return; lastCheck = Date.now(); try { await swReg.update(); } catch {} }

  const appUrl = location.origin + location.pathname.replace(/[^/]*$/, '');
  const navCbs = new Set();

  window.daybook = {
    web: true,
    authRedirect: appUrl, // the password-reset email brings you back here
    async loadData() { await ready(); guard(); try { return (await readBox('data')) || null; } catch { return null; } },
    async saveData(state) { await ready(); guard(); await writeBox('data', state); return true; },
    async getSession() { await ready(); guard(); try { return (await readBox('session')) || null; } catch { return null; } },
    async setSession(s) { await ready(); guard(); await writeBox('session', s); return true; },
    async clearSession() { await ready(); await kvDel('session'); return true; },

    lock: {
      async status() { await ready(); return status(); },
      async verify(pin) {
        await ready(); if (!lockCfg) return { ok: true };
        const st = status(); if (st.waitMs > 0) return { ok: false, waitMs: st.waitMs };
        try { if (!pinOk(pin)) throw 0; dataKey = await unwrapWithPin(lockCfg, pin); unlocked = true; if (lockCfg.fails) { lockCfg.fails = 0; lockCfg.until = 0; await kvSet('lock', lockCfg); } return { ok: true }; }
        catch { lockCfg.fails = (lockCfg.fails || 0) + 1; lockCfg.until = Date.now() + waitFor(lockCfg.fails); await kvSet('lock', lockCfg); return { ok: false, waitMs: waitFor(lockCfg.fails), left: Math.max(0, 5 - lockCfg.fails) }; }
      },
      async set(o = {}) {
        await ready(); guard();
        if (lockCfg) { try { if (!pinOk(o.current)) throw 0; await unwrapWithPin(lockCfg, o.current); } catch { return { ok: false, wrong: true }; } }
        if (o.pin != null && !pinOk(o.pin)) return { ok: false, bad: true };
        const minutes = [0, 1, 5, 15, 30, 60].includes(Number(o.minutes)) ? Number(o.minutes) : 5;
        let next = Object.assign({}, lockCfg || {}, { minutes, hide: o.hide !== false, fails: 0, until: 0 });
        if (o.pin != null) {
          const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
          Object.assign(next, await wrapWithPin(key, o.pin));
          const raw = await crypto.subtle.exportKey('raw', key);
          const fixed = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']); // keep only a non-extractable copy in memory
          await rekey(fixed);
        }
        if (o.pin != null && next.bio) { next.bio = false; if (AND) native({ t: 'bioOff' }); }
        if (!next.wrapped) return { ok: false, bad: true };
        await kvSet('lock', next); lockCfg = next; unlocked = true; return { ok: true };
      },
      async off(current) {
        await ready(); if (!lockCfg) return { ok: true };
        try { if (!pinOk(current)) throw 0; dataKey = await unwrapWithPin(lockCfg, current); } catch { return { ok: false, wrong: true }; }
        if (lockCfg.bio && AND) native({ t: 'bioOff' });
        await rekey(await deviceKey()); await kvDel('lock'); lockCfg = null; unlocked = true; return { ok: true };
      },
      async setBio(on) { await ready(); if (on) guard(); /* turning it off is allowed while locked (it opens nothing) */ if (!lockCfg) return { ok: false }; lockCfg.bio = !!on; await kvSet('lock', lockCfg); return { ok: true }; },
      async lock() { await ready(); if (lockCfg) { unlocked = false; dataKey = null; } return true; },
      async reset() { await kvClear(); try { (await caches.keys()).forEach(k => caches.delete(k)); } catch {} location.reload(); return true; }
    },

    auth: {
      async recoveryStart(email) { const em = String(email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return false; await ready(); guard(); await writeBox('recovery', { email: em, at: Date.now() }); return true; },
      async recoveryGet() { await ready(); guard(); try { const o = await readBox('recovery'); return o && Date.now() - o.at < 7200000 ? { email: o.email } : null; } catch { return null; } },
      async recoveryEnd() { await kvDel('recovery'); return true; },
      // The reset email can bring you back to this address with #access_token=…&type=recovery.
      async takeLink() { const h = location.hash; if (/type=recovery/.test(h) || /error_description=/.test(h)) { const link = location.href; history.replaceState(null, '', location.pathname + '#today'); return link; } return null; },
      onLink(cb) { window.addEventListener('hashchange', () => { if (/type=recovery/.test(location.hash)) cb(); }); return () => {}; }
    },

    // files
    async saveFile(o) { return download(o.name, o.data, o.encoding === 'base64' ? 'application/octet-stream' : 'text/plain;charset=utf-8', o.encoding === 'base64'); },
    async saveMany(files) { for (const f of files || []) download(f.name, f.data, 'application/octet-stream', f.encoding === 'base64'); return 'Downloads'; },
    async saveCopy(o) { return download(o.name, o.password ? await protect(o.data, o.password) : o.data, 'application/json'); },
    async openJson() {
      const text = await pickFile('.json,application/json'); if (!text) return null;
      let o; try { o = JSON.parse(text); } catch { throw new Error('This is not a Yliop backup file.'); }
      if (o && o.protected) { pendingCopy = o; return { needsPassword: true }; }
      return o;
    },
    async unlockCopy(pw) { if (!pendingCopy) return null; try { const o = await unprotect(pendingCopy, String(pw || '')); pendingCopy = null; return o; } catch (e) { if (/PC/.test(e.message)) throw e; return { wrongPassword: true }; } },
    async saveWorkbook() { throw new Error('The Excel workbook is made by Yliop on your PC.'); },
    async openBackups() { return false; },
    async print() { window.print(); return true; },
    async printPdf() { window.print(); return true; },
    async openExternal(url) { const u = String(url || ''); if (/^https:\/\//i.test(u) || /^mailto:/i.test(u)) window.open(u, '_blank', 'noopener,noreferrer'); return true; },
    files: { async pick() { throw new Error('Attachments are added in Yliop on your PC.'); }, async open() { return false; }, async remove() { return true; }, async has() { return false; } },

    // app
    async info() { return { version: VERSION, platform: 'web' }; },
    async notify(o) { return notify(o); },
    // fingerprint unlock (Android app): the PIN is kept encrypted by a fingerprint-only hardware key
    biometric: AND ? {
      async available() { const c = await Promise.race([native({ t: 'caps' }), new Promise(r => setTimeout(() => r(null), 1500))]); return !!(c && c.bio); },
      async enable(pin) { const r = await native({ t: 'bioEnroll', pin: String(pin || '') }); return !!(r && r.ok); },
      async unlock() { return native({ t: 'bioUnlock' }); }, // { pin } | { cancel } | { invalid } | { none }
      async disable() { await native({ t: 'bioOff' }); return true; }
    } : null,
    // reminders in advance: the Android app schedules them itself (they arrive with Yliop closed)
    async reminderCaps() {
      if (!AND) return null;
      return Promise.race([native({ t: 'caps' }), new Promise(r => setTimeout(() => r(null), 1500))]); // older app: no answer
    },
    schedule(items) {
      if (!AND) return;
      const clean = (items || []).slice(0, 60).map(r => ({ id: String(r.id).slice(0, 120), at: Number(r.at), title: String(r.title).slice(0, 120), body: String(r.body).slice(0, 300), hash: /^[a-z]{2,20}$/.test(r.hash) ? r.hash : 'today' }));
      AND.postMessage(JSON.stringify({ t: 'schedule', id: 'sched', items: clean }));
    },
    // notification permission: the phone's own (Android app) or the browser's
    notifyAccess: {
      async state() { if (AND) return (await native({ t: 'permState' })).state; return 'Notification' in window ? Notification.permission : 'unsupported'; },
      async request() { if (AND) return (await native({ t: 'permRequest' })).state; if (!('Notification' in window)) return 'unsupported'; try { return await Notification.requestPermission(); } catch { return Notification.permission; } }
    },
    // updates: a new version downloads in the background; "Update" switches to it at once
    async getUpdate() { return upd; },
    async checkUpdate() { await checkNow(); return upd; },
    async installUpdate() {
      if (swReg && swReg.waiting) {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
        setTimeout(() => location.reload(), 4000); // in case the switch is slow
      } else location.reload();
    },
    onUpdate(cb) { updCbs.add(cb); return () => updCbs.delete(cb); },
    onAction() { return () => {}; },
    onNav(cb) { navCbs.add(cb); return () => navCbs.delete(cb); },
    gcal: { async status() { return { configured: false, connected: false, web: true }; }, async connect() { return null; }, async disconnect() { return true; }, async calendars() { return []; }, async list() { return []; }, async insert() { return null; }, async patch() { return null; }, async remove() { return true; }, async upload() { return null; } }
  };

  // ---------- installable app + silent updates ----------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then((reg) => {
      swReg = reg;
      // a new version that finished downloading waits here until "Update" (or the next start)
      const watch = (w) => {
        if (!w) return;
        const check = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) setUpd({ state: 'ready', version: '' , web: true }); };
        check(); w.addEventListener('statechange', check);
      };
      watch(reg.waiting);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      setInterval(checkNow, 3600000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 300000) checkNow(); });
    }).catch(() => {});
    // tapping a notification opens that page
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.nav) navCbs.forEach(cb => cb(e.data.nav)); });
  }
})();
