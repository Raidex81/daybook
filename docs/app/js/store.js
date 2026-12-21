// Local-first store. Everything lives in one JSON file on this computer (via main.js);
// when the person signs in, cloud.js pushes items marked dirty and pulls changes.
// Each shareable thing (a plan, a list, a wallet, a menu, a note...) is one "item".
'use strict';
window.Store = (() => {
  const api = window.daybook;
  let state = null;
  const listeners = new Set();
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const idList = (a) => Array.isArray(a) && a.every(x => isObj(x) && x.id != null);
  // Three-way merge of an item edited on two devices: base = how it was at the last sync,
  // mine = this device, theirs = the cloud. Lists of things with an id (expenses, payments,
  // plans, list entries…) are merged entry by entry: additions from both sides are kept, an
  // entry deleted on one side is deleted, an entry changed on both is merged field by field.
  // When both changed the same single value, this device's (newest) edit wins.
  function merge3(base, mine, theirs) {
    if (same(mine, base)) return clone(theirs);
    if (same(theirs, base) || same(mine, theirs)) return clone(mine);
    if (idList(mine) && idList(theirs) && (base === undefined || idList(base))) {
      const b = new Map((base || []).map(x => [x.id, x])), m = new Map(mine.map(x => [x.id, x])), seen = new Set(), out = [];
      for (const x of theirs) {
        seen.add(x.id);
        if (b.has(x.id) && !m.has(x.id)) continue;            // deleted here
        out.push(m.has(x.id) ? merge3(b.get(x.id), m.get(x.id), x) : clone(x));
      }
      for (const x of mine) if (!seen.has(x.id) && !b.has(x.id)) out.push(clone(x)); // new here (deleted there → stays deleted)
      return out;
    }
    if (isObj(mine) && isObj(theirs) && (base === undefined || isObj(base))) {
      const out = {};
      for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
        const v = merge3(base ? base[k] : undefined, mine[k], theirs[k]);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    return clone(mine);
  }
  // Settings that follow the person to every device (look and size stay per device).
  const SYNCED = ['name', 'currency', 'categories', 'sections', 'lang', 'reminders', 'news'];
  // ---------- what was added (for "What's new") ----------
  // Things inside an item that have an id (expenses, fixed payments, list entries…).
  const SUBS = ['entries', 'bills', 'rows'];
  const subIds = (data) => { const o = {}; for (const k of SUBS) if (Array.isArray(data && data[k])) o[k] = new Set(data[k].filter(x => x && x.id != null).map(x => String(x.id))); return o; };
  // What this device added itself never counts as news here (even when the news comes back from the other device).
  function localAdd(ids) {
    if (!ids.length) return;
    const l = (state.settings.localAdds || []).concat(ids);
    state.settings.localAdds = l.slice(-600);
  }
  const addHooks = new Set();
  function onAdded(fn) { addHooks.add(fn); return () => addHooks.delete(fn); }
  const syncedSettings = () => Object.fromEntries(SYNCED.map(k => [k, clone(state.settings[k])]));

  const defaults = () => ({
    v: 1,
    settings: {
      setupDone: false, name: '', currency: 'EUR', lang: I18N.detect(),
      categories: D.CATEGORIES.map(c => t(c)),
      sections: Object.fromEntries(D.SECTIONS.map(s => [s.id, true])),
      mode: 'keyboard', size: 'normal', accent: '#2f6fed', theme: 'light'
    },
    items: {},
    sync: { lastPull: null, userId: null }
  });

  async function init() {
    let saved = null;
    try { saved = await api.loadData(); } catch (e) { console.warn('load failed', e); }
    I18N.lang = (saved && saved.settings && saved.settings.lang) || I18N.detect();
    state = defaults();
    if (saved && saved.v) {
      state.settings = Object.assign(state.settings, saved.settings || {});
      state.settings.sections = Object.assign(defaults().settings.sections, (saved.settings || {}).sections || {});
      state.items = saved.items || {};
      state.sync = Object.assign(state.sync, saved.sync || {});
    }
    I18N.lang = state.settings.lang || 'en';
  }

  const persist = U.debounce(() => { api.saveData(state).catch(e => { if (!/Switching accounts/.test(e.message || '')) U.toast(t('Could not save: {e}', { e: e.message })); }); }, 400);
  // Saves right away (before switching to another account).
  const flush = () => api.saveData(state);
  function changed(what) { persist(); listeners.forEach(fn => fn(what)); }
  const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  const settings = () => state.settings;
  function setSettings(patch) {
    Object.assign(state.settings, patch);
    const it = me() && state.items[me()];
    if (it && it.kind === 'settings' && !same(it.data, syncedSettings())) { touch(it); it.data = syncedSettings(); }
    changed('settings');
  }
  // The settings item: one per account, its id is the account id. Created after the first pull,
  // so a new device takes the settings that are already in the cloud instead of overwriting them.
  function ensureSettingsItem() {
    const id = me(); if (!id || (state.items[id] && state.items[id].kind === 'settings')) return;
    state.items[id] = { id, kind: 'settings', title: '', data: syncedSettings(), owner: id, local_ts: Date.now(), dirty: true, deleted: false, shares: [] };
    persist();
  }
  // Before an item that was synced gets its first local edit, remember how it was (for merge3).
  function touch(it) { if (!it.dirty && it.updated_at && it.base === undefined) it.base = clone({ title: it.title, data: it.data }); it.local_ts = Date.now(); it.dirty = true; }
  const sync = () => state.sync;
  function setSync(patch) { Object.assign(state.sync, patch); persist(); }

  const me = () => state.sync.userId;
  const mine = (it) => !it.owner || it.owner === me();
  const canEdit = (it) => mine(it) || !!it.can_edit;

  function all(kind) {
    return Object.values(state.items).filter(i => !i.deleted && i.kind !== 'settings' && (!kind || i.kind === kind));
  }
  const get = (id) => { const i = state.items[id]; return i && !i.deleted ? i : null; };

  function create(kind, title, data) {
    const it = { id: U.uid(), kind, title: title || '', data: data || {}, owner: me() || null, local_ts: Date.now(), dirty: true, deleted: false, shares: [] };
    state.items[it.id] = it;
    localAdd(['i:' + it.id]);
    changed({ id: it.id, kind });
    return it;
  }
  // update(id, fn) lets the caller mutate it.data in place; or pass {title, data} patch.
  function update(id, fnOrPatch, opts = {}) {
    const it = state.items[id];
    if (!it) return null;
    if (!canEdit(it)) { U.toast(t('This was shared with you as read-only.')); return it; }
    if (!it.dirty && it.updated_at && it.base === undefined) it.base = clone({ title: it.title, data: it.data });
    const before = subIds(it.data);
    if (typeof fnOrPatch === 'function') fnOrPatch(it.data, it);
    else { if ('title' in fnOrPatch) it.title = fnOrPatch.title; if (fnOrPatch.data) Object.assign(it.data, fnOrPatch.data); }
    const after = subIds(it.data), mine = [];
    for (const k of Object.keys(after)) for (const x of after[k]) if (!(before[k] && before[k].has(x))) mine.push(k + ':' + x);
    localAdd(mine);
    it.local_ts = Date.now(); it.dirty = true;
    if (!opts.silent) changed({ id, kind: it.kind }); else persist();
    return it;
  }
  function remove(id) {
    const it = state.items[id];
    if (!it) return () => {};
    if (!mine(it)) { // a shared item: just hide it here; the owner still has it
      it.hidden_local = true; it.deleted = true; changed({ id, kind: it.kind });
      return () => { it.deleted = false; it.hidden_local = false; changed({ id, kind: it.kind }); };
    }
    if (!it.dirty && it.updated_at && it.base === undefined) it.base = clone({ title: it.title, data: it.data });
    it.deleted = true; it.dirty = true; it.local_ts = Date.now();
    changed({ id, kind: it.kind });
    return () => { it.deleted = false; it.dirty = true; it.local_ts = Date.now(); changed({ id, kind: it.kind }); };
  }

  // ----- used by cloud.js -----
  const raw = () => state.items;
  function mergeRemote(rows) {
    let touched = false;
    const firstSync = !state.sync.lastPull, added = [];
    for (const r of rows) {
      const local = state.items[r.id];
      if (!firstSync && !r.deleted && r.kind !== 'settings') {
        if (!local) added.push({ id: 'i:' + r.id, item: r });
        else if (!local.deleted) {
          const had = subIds(local.data), now = subIds(r.data || {});
          for (const k of Object.keys(now)) for (const x of now[k]) if (!(had[k] && had[k].has(x))) added.push({ id: k + ':' + x, item: r, key: k, obj: (r.data[k] || []).find(o => String(o.id) === x) });
        }
      }
      if (local && local.hidden_local) continue;
      if (local && local.dirty && !local.deleted) {
        if (r.deleted) { /* deleted on the other device: that wins over edits here */ }
        else if (local.updated_at === r.updated_at) continue;     // the cloud hasn't changed since our base
        else {
          // Both sides changed it: merge, keep it dirty so the merged version is pushed next.
          const base = local.base || (local.updated_at ? undefined : null);
          const merged = merge3(base || undefined, { title: local.title, data: local.data }, { title: r.title || '', data: r.data || {} });
          Object.assign(local, { title: merged.title || '', data: merged.data || {}, updated_at: r.updated_at, base: clone({ title: r.title || '', data: r.data || {} }), can_edit: r.can_edit, owner_name: r.owner_name });
          if (r.kind === 'settings' && r.id === me()) applySettings(local.data);
          touched = true; continue;
        }
      } else if (local && local.dirty && local.deleted) continue; // our deletion will be pushed
      const same = local && !local.dirty && local.title === (r.title || '') && !!local.deleted === !!r.deleted &&
        local.can_edit === r.can_edit && local.owner_name === r.owner_name && JSON.stringify(local.data) === JSON.stringify(r.data || {});
      if (same) { local.updated_at = r.updated_at; continue; }
      state.items[r.id] = Object.assign(local || {}, {
        id: r.id, kind: r.kind, title: r.title || '', data: r.data || {}, owner: r.owner,
        deleted: !!r.deleted, updated_at: r.updated_at, dirty: false, local_ts: Date.parse(r.updated_at) || Date.now(),
        can_edit: r.can_edit, owner_name: r.owner_name, shares: (local && local.shares) || []
      });
      if (r.kind === 'settings' && r.id === me()) applySettings(r.data || {});
      touched = true;
    }
    if (added.length) { const mineSet = new Set(state.settings.localAdds || []); const news = added.filter(a => !mineSet.has(a.id)); if (news.length) addHooks.forEach(fn => { try { fn(news); } catch (e) { console.warn(e); } }); }
    if (touched) changed('remote');
  }
  function applySettings(d) {
    for (const k of SYNCED) if (d[k] !== undefined) state.settings[k] = clone(d[k]);
    if (d.sections) state.settings.sections = Object.assign(defaults().settings.sections, d.sections);
    if (d.lang) I18N.lang = d.lang;
  }
  function markClean(id, updated_at) { const it = state.items[id]; if (it) { it.dirty = false; delete it.base; if (updated_at) it.updated_at = updated_at; } persist(); }
  function setShares(id, shares) { const it = state.items[id]; if (it) { it.shares = shares; changed({ id, kind: it.kind }); } }
  function claimLocal(userId) { for (const it of Object.values(state.items)) if (!it.owner) { it.owner = userId; it.dirty = true; } persist(); }
  function dropForeign(userId, keepIds) {
    for (const [id, it] of Object.entries(state.items)) {
      const foreign = it.owner && it.owner !== userId;
      if (foreign && (!keepIds || !keepIds.has(id))) delete state.items[id];
    }
    changed('remote');
  }
  // Purge items that are deleted and already synced (keeps the file small).
  function compact() {
    for (const [id, it] of Object.entries(state.items)) if (it.deleted && !it.dirty && !it.hidden_local) delete state.items[id];
  }

  // Backup / restore of the whole diary as a JSON file.
  const exportAll = () => JSON.stringify({ app: 'Yliop', exported: new Date().toISOString(), settings: state.settings, items: state.items }, null, 1);
  function importAll(obj) {
    if (!obj || !['Yliop', 'Daybook'].includes(obj.app) || typeof obj.items !== 'object') throw new Error(t('This is not a Yliop backup file.'));
    for (const [id, it] of Object.entries(obj.items)) {
      if (!it || typeof it !== 'object' || !it.kind) continue;
      if (!state.items[id] || (it.local_ts || 0) > (state.items[id].local_ts || 0)) state.items[id] = Object.assign(it, { dirty: true, owner: it.owner || me() || null });
    }
    if (obj.settings) state.settings = Object.assign(state.settings, obj.settings, { setupDone: true });
    changed('import');
  }

  return { init, flush, on, onAdded, localAdds: () => new Set(state.settings.localAdds || []), settings, setSettings, ensureSettingsItem, merge3, sync, setSync, me, mine, canEdit, all, get, create, update, remove, raw, mergeRemote, markClean, setShares, claimLocal, dropForeign, compact, exportAll, importAll };
})();
