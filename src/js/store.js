// Local-first store. Everything lives in one JSON file on this computer (via main.js);
// when the person signs in, cloud.js pushes items marked dirty and pulls changes.
// Each shareable thing (a plan, a list, a wallet, a menu, a note...) is one "item".
'use strict';
window.Store = (() => {
  const api = window.daybook;
  let state = null;
  const listeners = new Set();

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

  const persist = U.debounce(() => { api.saveData(state).catch(e => U.toast(t('Could not save: {e}', { e: e.message }))); }, 400);
  function changed(what) { persist(); listeners.forEach(fn => fn(what)); }
  const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  const settings = () => state.settings;
  function setSettings(patch) { Object.assign(state.settings, patch); changed('settings'); }
  const sync = () => state.sync;
  function setSync(patch) { Object.assign(state.sync, patch); persist(); }

  const me = () => state.sync.userId;
  const mine = (it) => !it.owner || it.owner === me();
  const canEdit = (it) => mine(it) || !!it.can_edit;

  function all(kind) {
    return Object.values(state.items).filter(i => !i.deleted && (!kind || i.kind === kind));
  }
  const get = (id) => { const i = state.items[id]; return i && !i.deleted ? i : null; };

  function create(kind, title, data) {
    const it = { id: U.uid(), kind, title: title || '', data: data || {}, owner: me() || null, local_ts: Date.now(), dirty: true, deleted: false, shares: [] };
    state.items[it.id] = it;
    changed({ id: it.id, kind });
    return it;
  }
  // update(id, fn) lets the caller mutate it.data in place; or pass {title, data} patch.
  function update(id, fnOrPatch, opts = {}) {
    const it = state.items[id];
    if (!it) return null;
    if (!canEdit(it)) { U.toast(t('This was shared with you as read-only.')); return it; }
    if (typeof fnOrPatch === 'function') fnOrPatch(it.data, it);
    else { if ('title' in fnOrPatch) it.title = fnOrPatch.title; if (fnOrPatch.data) Object.assign(it.data, fnOrPatch.data); }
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
    it.deleted = true; it.dirty = true; it.local_ts = Date.now();
    changed({ id, kind: it.kind });
    return () => { it.deleted = false; it.dirty = true; it.local_ts = Date.now(); changed({ id, kind: it.kind }); };
  }

  // ----- used by cloud.js -----
  const raw = () => state.items;
  function mergeRemote(rows) {
    let touched = false;
    for (const r of rows) {
      const local = state.items[r.id];
      if (local && local.hidden_local) continue;
      if (local && local.dirty && local.local_ts > Date.parse(r.updated_at)) continue; // our newer edit wins, will be pushed
      const same = local && !local.dirty && local.title === (r.title || '') && !!local.deleted === !!r.deleted &&
        local.can_edit === r.can_edit && local.owner_name === r.owner_name && JSON.stringify(local.data) === JSON.stringify(r.data || {});
      if (same) { local.updated_at = r.updated_at; continue; }
      state.items[r.id] = Object.assign(local || {}, {
        id: r.id, kind: r.kind, title: r.title || '', data: r.data || {}, owner: r.owner,
        deleted: !!r.deleted, updated_at: r.updated_at, dirty: false, local_ts: Date.parse(r.updated_at) || Date.now(),
        can_edit: r.can_edit, owner_name: r.owner_name, shares: (local && local.shares) || []
      });
      touched = true;
    }
    if (touched) changed('remote');
  }
  function markClean(id, updated_at) { const it = state.items[id]; if (it) { it.dirty = false; if (updated_at) it.updated_at = updated_at; } persist(); }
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

  return { init, on, settings, setSettings, sync, setSync, me, mine, canEdit, all, get, create, update, remove, raw, mergeRemote, markClean, setShares, claimLocal, dropForeign, compact, exportAll, importAll };
})();
