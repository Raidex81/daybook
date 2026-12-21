// Sync and sharing through Supabase, using its REST endpoints directly (no SDK needed).
// Works offline-first: if there is no connection, nothing is lost — dirty items wait here.
'use strict';
window.Cloud = (() => {
  const cfg = window.DAYBOOK_CONFIG || {};
  const base = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = cfg.SUPABASE_ANON_KEY || '';
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) && key.length > 20;
  const api = window.daybook;

  let session = null;           // { access_token, refresh_token, expires_at, user:{id,email} }
  let status = configured ? 'signed-out' : 'off';
  let statusMsg = '';
  let syncing = null, again = false, timer = null, rounds = 0;
  let people = [];
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => fn(status, statusMsg));
  const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const setStatus = (s, m = '') => { status = s; statusMsg = m; emit(); };
  // On the PC, tell Yliop which account this diary belongs to, so it can be switched back to later.
  const register = () => { try { if (session && api.profiles) api.profiles.register({ key: session.user.id, email: session.user.email, name: session.user.name || Store.settings().name || '' }).catch(() => {}); } catch {} };

  // ---------- HTTP ----------
  const locked = () => !!(window.Lock && Lock.state && Lock.state().locked);
  async function raw(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
    const h = { apikey: key, 'Content-Type': 'application/json', ...headers };
    if (auth && session) h.Authorization = 'Bearer ' + session.access_token;
    const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    if (!res.ok) {
      const msg = (json && (json.msg || json.message || json.error_description || json.error)) || res.statusText;
      const err = new Error(msg); err.status = res.status; throw err;
    }
    return json;
  }
  async function req(path, opts) {
    if (!session) throw new Error(t('Not signed in'));
    if (locked()) throw new Error('Yliop is locked'); // the new sign-in couldn't be saved while locked
    if (session.expires_at && Date.now() / 1000 > session.expires_at - 60) await refresh();
    try { return await raw(path, opts); }
    catch (e) { if (e.status === 401) { await refresh(); return raw(path, opts); } throw e; }
  }
  // The server replaces the refresh token every time it is used, so the new one must reach the disk.
  // If saving fails (Yliop locked with the PIN, for example), it is kept in memory and saved again
  // as soon as possible; otherwise the next start would use a dead token and be signed out.
  let unsaved = false, refreshing = null;
  async function keep(s) {
    session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)), user: { id: s.user.id, email: s.user.email, name: (s.user.user_metadata || {}).display_name || '' } };
    await saveSession();
  }
  async function saveSession() {
    if (!session) return;
    try { unsaved = (await api.setSession(session)) === false; } catch { unsaved = true; }
  }
  // One renewal at a time: two at once would spend the same refresh token twice.
  function refresh() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const token = session && session.refresh_token;
      if (!token) throw new Error(t('Not signed in'));
      try { await keep(await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: token }, auth: false })); }
      catch (e) {
        if (e.status === 400 || e.status === 401) {
          await signOut(true);
          // Say so, instead of quietly stopping: nothing syncs until the person signs in again.
          try { if (window.daybook && window.daybook.notify) window.daybook.notify({ title: 'Yliop', body: t('Yliop was signed out of your account. Sign in again so it syncs with your other devices.'), hash: 'people' }).catch(() => {}); } catch {}
        }
        throw e;
      }
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  // ---------- account ----------
  async function init() {
    if (!configured) { setStatus('off'); return; }
    session = await api.getSession();
    if (session && session.user) { Store.setSync({ userId: session.user.id }); setStatus('ok'); register(); syncSoon(200); }
    else { session = null; setStatus('signed-out'); }
    Store.on((what) => { if (what && typeof what === 'object') syncSoon(2500); });
    setInterval(() => { if (session) syncSoon(0); }, 45000);
    window.addEventListener('focus', () => { if (session) syncSoon(300); });
    window.addEventListener('yliop:unlocked', () => { if (session) { saveSession(); syncSoon(300); } });
    window.addEventListener('online', () => { if (session) syncSoon(300); });
  }
  async function afterSignIn(s) {
    await keep(s);
    const prev = Store.sync().userId;
    if (prev && prev !== session.user.id) { Store.dropForeign(session.user.id); Store.setSync({ lastPull: null }); }
    Store.setSync({ userId: session.user.id, lastPull: prev === session.user.id ? Store.sync().lastPull : null });
    Store.claimLocal(session.user.id); // what you made before signing in becomes yours in the cloud
    register();
    setStatus('ok');
    await syncNow();
  }
  async function signUp(email, password, name) {
    const r = await raw('/auth/v1/signup', { method: 'POST', body: { email, password, data: { display_name: name || '' } }, auth: false });
    if (r && r.access_token) { await afterSignIn(r); return 'in'; }
    return 'confirm'; // email confirmation is on in Supabase
  }
  async function signIn(email, password) {
    await afterSignIn(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false }));
  }
  // ---------- forgotten password ----------
  // 1) send the email; Yliop remembers which address it asked for (2 hours).
  async function resetPassword(email) {
    const em = String(email || '').trim().toLowerCase();
    await raw('/auth/v1/recover?redirect_to=' + encodeURIComponent(api.authRedirect || 'yliop://reset'), { method: 'POST', body: { email: em }, auth: false });
    await api.auth.recoveryStart(em);
  }
  // 2) the link from the email (opened by Windows, or pasted): returns a short-lived recovery session.
  function parseLink(text) {
    const s = String(text || '').trim();
    const m = s.match(/(?:yliop:\/\/|https?:\/\/)\S+/i); if (!m) return null;
    let u; try { u = new URL(m[0]); } catch { return null; }
    const p = new URLSearchParams(u.search); new URLSearchParams(u.hash.replace(/^#/, '')).forEach((v, k) => p.set(k, v));
    if (/^https?:$/.test(u.protocol) && /\.supabase\.co$/i.test(u.hostname) && u.origin !== base) return { error: t('This link is not from Yliop.') };
    if (p.get('error_description') || p.get('error')) return { error: /expired|invalid/i.test(p.get('error_description') || '') ? t('This link has expired or was already used. Ask for a new one.') : (p.get('error_description') || p.get('error')) };
    if (p.get('access_token') && p.get('type') === 'recovery') return { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in')) || 3600 };
    const th = p.get('token_hash') || p.get('token');
    if (th && p.get('type') === 'recovery' && /^[A-Za-z0-9_-]{6,200}$/.test(th)) return { token_hash: th };
    return null;
  }
  async function openRecovery(text) {
    const pend = await api.auth.recoveryGet();
    if (!pend) throw new Error(t('Ask for a new reset email from this Yliop first (Forgot password?).'));
    const l = parseLink(text);
    if (!l) throw new Error(t("That doesn't look like the reset link. Copy the whole address."));
    if (l.error) throw new Error(l.error);
    let s;
    if (l.token_hash) s = await raw('/auth/v1/verify', { method: 'POST', body: { type: 'recovery', token_hash: l.token_hash }, auth: false });
    else {
      const user = await raw('/auth/v1/user', { headers: { Authorization: 'Bearer ' + l.access_token }, auth: false });
      s = { ...l, user };
    }
    if (!s || !s.access_token || !s.user) throw new Error(t('This link has expired or was already used. Ask for a new one.'));
    // Only the account this Yliop asked a reset for: a link from someone else's account is refused.
    if (String(s.user.email || '').toLowerCase() !== pend.email) throw new Error(t('This link is for a different email than the one you asked to reset.'));
    return s;
  }
  // 3) the new password; then the person is signed in.
  async function finishRecovery(s, password) {
    await raw('/auth/v1/user', { method: 'PUT', body: { password }, headers: { Authorization: 'Bearer ' + s.access_token }, auth: false });
    await api.auth.recoveryEnd();
    await afterSignIn(s);
  }
  async function changePassword(current, password) {
    if (!session) throw new Error(t('Not signed in'));
    try { await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: session.user.email, password: current }, auth: false }); }
    catch (e) { if (e.status === 400) throw new Error(t('The current password is wrong.')); throw e; }
    await req('/auth/v1/user', { method: 'PUT', body: { password } });
  }
  const strongPassword = (p) => String(p).length >= 10 && /[A-Za-zÀ-ÿ]/.test(p) && /\d/.test(p);
  async function signOut(silent) {
    try { if (session && !silent) await raw('/auth/v1/logout', { method: 'POST' }); } catch {}
    const uid = session && session.user.id;
    session = null; await api.clearSession();
    if (uid && !silent && api.profiles) api.profiles.left(uid).catch(() => {});
    if (uid) Store.dropForeign(uid);             // things others shared leave with the account
    Store.setSync({ lastPull: null });
    people = [];
    setStatus('signed-out');
  }
  const user = () => session && session.user;
  async function setDisplayName(name) {
    await req('/rest/v1/profiles?id=eq.' + session.user.id, { method: 'PATCH', body: { display_name: name.slice(0, 80) } });
    session.user.name = name; await api.setSession(session);
  }

  // ---------- sync ----------
  function syncSoon(ms) { if (!session) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }
  async function syncNow() {
    if (!session) return;
    if (locked()) return;          // nothing goes in or out while Yliop is locked; it syncs on unlock
    if (unsaved) await saveSession();
    if (syncing) { again = true; return syncing; }
    syncing = (async () => {
      setStatus('syncing');
      try {
        await pull();                 // first see what the other devices changed (merged into local edits)
        Store.ensureSettingsItem();   // settings follow the account to every device
        await push();
        await pull();
        await reconcile(); // drops things someone stopped sharing with you
        if (rounds++ % 6 === 0) { await loadShares(); await loadPeople(); }
        Store.compact();
        setStatus('ok', new Date().toLocaleTimeString(I18N.locale(), { hour: '2-digit', minute: '2-digit' }));
      } catch (e) {
        setStatus('error', e.message || String(e));
      } finally {
        syncing = null;
        if (again) { again = false; syncSoon(500); }
      }
    })();
    return syncing;
  }
  async function push() {
    const dirty = Object.values(Store.raw()).filter(i => i.dirty && !i.hidden_local);
    const mine = dirty.filter(i => Store.mine(i));
    for (let k = 0; k < mine.length; k += 40) {
      const chunk = mine.slice(k, k + 40);
      const rows = await req('/rest/v1/items?on_conflict=id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: chunk.map(i => ({ id: i.id, kind: i.kind, title: i.title || '', data: i.data || {}, deleted: !!i.deleted }))
      });
      for (const r of rows || []) Store.markClean(r.id, r.updated_at);
    }
    for (const i of dirty.filter(i => !Store.mine(i))) {
      if (!i.can_edit) { Store.markClean(i.id); continue; }
      const rows = await req('/rest/v1/items?id=eq.' + i.id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { title: i.title || '', data: i.data || {} } });
      Store.markClean(i.id, rows && rows[0] && rows[0].updated_at);
    }
  }
  async function pull() {
    for (let guard = 0; guard < 40; guard++) {
      const rows = await req('/rest/v1/rpc/pull_items', { method: 'POST', body: { since: Store.sync().lastPull } });
      if (!rows || !rows.length) break;
      Store.mergeRemote(rows);
      Store.setSync({ lastPull: rows[rows.length - 1].updated_at });
      if (rows.length < 500) break;
    }
  }
  // Removes things whose owner stopped sharing them with you.
  async function reconcile() {
    const ids = new Set();
    for (let off = 0; ; off += 1000) {
      const rows = await req(`/rest/v1/items?select=id&order=id&limit=1000&offset=${off}`);
      rows.forEach(r => ids.add(r.id));
      if (rows.length < 1000) break;
    }
    const dirtyMine = new Set(Object.values(Store.raw()).filter(i => i.dirty).map(i => i.id));
    for (const id of dirtyMine) ids.add(id);
    Store.dropForeign(session.user.id, ids);
  }
  async function loadShares() {
    const rows = await req('/rest/v1/item_shares?select=item_id,user_id,can_edit');
    const by = {};
    for (const r of rows) if (r.user_id !== session.user.id) (by[r.item_id] = by[r.item_id] || []).push({ user_id: r.user_id, can_edit: r.can_edit });
    for (const it of Object.values(Store.raw())) {
      if (!Store.mine(it)) continue;
      const next = by[it.id] || [];
      if (JSON.stringify(next) !== JSON.stringify(it.shares || [])) Store.setShares(it.id, next);
    }
  }

  // ---------- people & sharing ----------
  async function loadPeople() { people = (await req('/rest/v1/rpc/my_people', { method: 'POST', body: {} })) || []; emit(); return people; }
  const getPeople = () => people;
  async function addPerson(email) {
    let found;
    try { found = await req('/rest/v1/rpc/find_person', { method: 'POST', body: { p_email: email } }); }
    catch (e) { throw /too many/i.test(e.message) ? new Error(t('Too many searches. Try again in an hour.')) : e; }
    if (!found || !found.length) throw new Error(t('No Yliop account uses that email yet. Ask them to install Yliop and create an account first.'));
    await req('/rest/v1/contacts?on_conflict=owner,contact_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: { contact_id: found[0].id } });
    await loadPeople();
    return found[0];
  }
  async function removePerson(id) { await req('/rest/v1/contacts?contact_id=eq.' + id, { method: 'DELETE' }); await loadPeople(); }
  async function share(itemId, userId, canEdit) {
    await syncNow(); // the item must exist in the cloud first
    await req('/rest/v1/item_shares?on_conflict=item_id,user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: { item_id: itemId, user_id: userId, can_edit: !!canEdit } });
    await loadShares();
  }
  async function unshare(itemId, userId) {
    await req(`/rest/v1/item_shares?item_id=eq.${itemId}&user_id=eq.${userId}`, { method: 'DELETE' });
    await loadShares();
  }
  async function leave(itemId) {
    await req(`/rest/v1/item_shares?item_id=eq.${itemId}&user_id=eq.${session.user.id}`, { method: 'DELETE' });
    Store.dropForeign(session.user.id, new Set(Object.keys(Store.raw()).filter(id => id !== itemId)));
  }
  // ---------- important emails (written by the email assistant, read-only here) ----------
  async function emails() {
    if (!session) return [];
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    // until the table exists in Supabase (404), there are simply no emails to show
    try { return (await req('/rest/v1/email_digest?select=id,thread_id,subject,sender,received_at,summary,tag,gmail_url,account&seen=eq.false&received_at=gte.' + encodeURIComponent(since) + '&order=received_at.desc&limit=20')) || []; }
    catch (e) { if (e.status === 404) return []; throw e; }
  }
  // The email behind an event (its Gmail thread id), with its text when the assistant saved it.
  async function emailByThread(threadId) {
    if (!session || !/^[0-9a-f]{6,32}$/i.test(String(threadId))) return null;
    try { const r = await req('/rest/v1/email_digest?select=subject,sender,received_at,summary,body,attachments,gmail_url&thread_id=eq.' + threadId + '&limit=1'); return (r && r[0]) || null; }
    catch (e) { if (e.status === 404) return null; throw e; }
  }
  async function markEmailSeen(id) {
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) return;
    await req('/rest/v1/email_digest?id=eq.' + id, { method: 'PATCH', body: { seen: true } });
  }
  const personName = (id) => { const p = people.find(x => x.id === id); return p ? (p.display_name || p.email) : t('Someone'); };

  return { configured, init, on, status: () => status, statusMsg: () => statusMsg, user, signUp, signIn, signOut, resetPassword, parseLink, openRecovery, finishRecovery, changePassword, strongPassword, setDisplayName, syncNow, loadPeople, getPeople, addPerson, removePerson, share, unshare, leave, personName, emails, markEmailSeen, emailByThread };
})();
