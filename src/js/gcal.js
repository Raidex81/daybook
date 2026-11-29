// Two-way sync between Daybook plans and one Google Calendar.
// Each linked plan keeps data.gcal = { id, cal, updated, h } where h is a fingerprint of the
// fields we sync, so we can tell which side changed since the last sync.
'use strict';
window.GCal = (() => {
  const api = window.daybook.gcal;
  let st = { configured: false, connected: false, email: '' };
  let busy = null, timer = null, lastSync = '', lastError = '';
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => fn());
  const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const opts = () => Object.assign({ calendar: 'primary', push: true, pull: true }, Store.settings().gcal || {});
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } };
  const hash = (p) => JSON.stringify([p.title, p.data.date, p.data.time || '', p.data.end || '', p.data.note || '']);
  const addHour = (t) => { const [h, m] = t.split(':').map(Number); const x = Math.min(23 * 60 + 59, h * 60 + m + 60); return U.pad(Math.floor(x / 60)) + ':' + U.pad(x % 60); };

  function toEvent(p) {
    const d = p.data, ev = { summary: p.title || '', description: d.note || '' };
    if (d.time) {
      const end = d.end && d.end > d.time ? d.end : addHour(d.time);
      ev.start = { dateTime: `${d.date}T${d.time}:00`, timeZone: tz() };
      ev.end = { dateTime: `${d.date}T${end}:00`, timeZone: tz() };
    } else {
      ev.start = { date: d.date };
      ev.end = { date: U.iso(U.addDays(U.parse(d.date), 1)) };
    }
    return ev;
  }
  function fromEvent(e) {
    const local = (s) => { const d = new Date(s); return { date: U.iso(d), time: U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) }; };
    if (e.start.date) return { date: e.start.date, time: '', end: '' };
    const s = local(e.start.dateTime), en = e.end && e.end.dateTime ? local(e.end.dateTime) : null;
    return { date: s.date, time: s.time, end: en && en.date === s.date ? en.time : '' };
  }

  async function refreshStatus() { try { st = await api.status(); } catch { st = { configured: false, connected: false }; } emit(); return st; }

  async function connect() {
    lastError = '';
    st = await api.connect({ ok: t('Daybook is connected to Google Calendar. You can close this tab.'), fail: t('Google sign-in did not finish. Go back to Daybook and try again.') });
    emit();
    await syncNow();
  }
  async function disconnect() {
    st = await api.disconnect();
    // Plans stay in Daybook; they just stop being linked.
    for (const p of Object.values(Store.raw())) if (p.kind === 'plan' && p.data && p.data.gcal) { delete p.data.gcal; }
    Store.setSettings({});
    emit();
  }

  function syncSoon(ms = 5000) { if (!st.connected) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }

  async function syncNow() {
    if (!st.connected) return;
    if (busy) return busy;
    busy = (async () => {
      lastError = ''; emit();
      const o = opts(), calId = o.calendar || 'primary';
      try {
        const all = Object.values(Store.raw()).filter(p => p.kind === 'plan');
        // 1) Daybook → Google
        if (o.push) {
          for (const p of all) {
            if (!Store.mine(p)) continue;
            const g = p.data.gcal;
            if (g && g.cal !== calId) continue;
            if (p.deleted) {
              if (g && g.id) { await api.remove(calId, g.id); Store.update(p.id, d => { delete d.gcal; }, { silent: true }); }
              continue;
            }
            if (!g) {
              const ev = await api.insert(calId, toEvent(p));
              Store.update(p.id, d => { d.gcal = { id: ev.id, cal: calId, updated: ev.updated, h: hash(p) }; }, { silent: true });
            } else if (g.h !== hash(p)) {
              const ev = await api.patch(calId, g.id, toEvent(p));
              if (ev) Store.update(p.id, d => { d.gcal = Object.assign(d.gcal, { updated: ev.updated, h: hash(p) }); }, { silent: true });
            }
          }
        }
        // 2) Google → Daybook (from 2 months ago to a year ahead)
        if (o.pull) {
          const min = U.addDays(new Date(), -60).toISOString(), max = U.addDays(new Date(), 400).toISOString();
          const events = await api.list(calId, min, max);
          const byId = {};
          for (const p of all) if (p.data.gcal && p.data.gcal.cal === calId && !p.deleted) byId[p.data.gcal.id] = p;
          let changed = false;
          for (const e of events) {
            const p = byId[e.id];
            if (e.status === 'cancelled') { if (p) { Store.remove(p.id); delete p.data.gcal; changed = true; } continue; }
            if (p && p.data.gcal.updated === e.updated) continue;
            const f = fromEvent(e);
            if (!p) {
              const np = Store.create('plan', e.summary || t('Untitled'), { date: f.date, time: f.time, end: f.end, note: e.description, color: '#2f6fed', done: false });
              Store.update(np.id, d => { d.gcal = { id: e.id, cal: calId, updated: e.updated, h: hash(np) }; }, { silent: true });
              changed = true;
            } else if (p.data.gcal.h === hash(p)) { // not changed here since last sync → take Google's version
              Store.update(p.id, d => { Object.assign(d, f, { note: e.description }); }, { silent: true });
              p.title = e.summary || p.title;
              Store.update(p.id, d => { d.gcal = Object.assign(d.gcal, { updated: e.updated, h: hash(p) }); });
              changed = true;
            }
          }
          if (changed) Store.setSettings({});
        }
        lastSync = new Date().toLocaleTimeString(I18N.locale(), { hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        lastError = e.message || String(e);
        if (/sign in again|Not connected/i.test(lastError)) await refreshStatus();
      } finally { busy = null; emit(); }
    })();
    return busy;
  }

  async function init() {
    await refreshStatus();
    Store.on((what) => { if (what && typeof what === 'object' && what.kind === 'plan') syncSoon(); });
    setInterval(() => syncSoon(0), 10 * 60 * 1000);
    if (st.connected) syncSoon(1500);
  }
  return { init, on, status: () => st, lastSync: () => lastSync, lastError: () => lastError, busy: () => !!busy, opts, connect, disconnect, syncNow, calendars: () => api.calendars() };
})();
