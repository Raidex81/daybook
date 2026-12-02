// Reminders in advance: the person chooses when to hear about the day's plans and payments
// (on the day, the evening before) and how long before each timed plan.
// Settings live in Store.settings().reminders and follow the account to every device.
// Delivery: the Android app schedules them natively (they arrive with Yliop closed); the PC and
// the browser version show them while Yliop runs (on the PC Yliop runs in the tray).
'use strict';
window.Reminders = (() => {
  const DEF = { day: { on: true, time: '08:00' }, eve: { on: false, time: '21:00' }, before: { on: true, minutes: 30 } };
  const BEFORE = [0, 5, 10, 15, 30, 60, 120, 1440];
  const conf = () => {
    const r = Store.settings().reminders || {};
    return { day: Object.assign({}, DEF.day, r.day), eve: Object.assign({}, DEF.eve, r.eve), before: Object.assign({}, DEF.before, r.before) };
  };
  const at = (day, hm) => { const [h, m] = String(hm || '08:00').split(':').map(Number); const d = U.parse(day); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
  const discreet = () => !!(window.Lock && Lock.state && Lock.state().enabled && Lock.state().hide);

  // What there is to do on a day: plans not done + payments due that day.
  function thingsOn(day) {
    const plans = Q.plansOn(day).filter(p => !p.data.done);
    const bills = window.Bills ? Bills.upcoming(10).filter(x => x.due === day) : [];
    return { plans, bills, n: plans.length + bills.length };
  }
  const line = (o) => [...o.plans.map(p => (p.data.time ? p.data.time + ' ' : '') + p.title), ...o.bills.map(x => t('Pay {n}', { n: x.b.name }))].join(' · ');

  // Every reminder in the next `days` days: { id, at (ms), title, body, hash }.
  function list(days = 7, now = Date.now()) {
    const c = conf(), out = [], hide = discreet();
    const today = new Date(now);
    for (let i = 0; i <= days; i++) {
      const day = U.iso(U.addDays(today, i)), o = thingsOn(day);
      if (o.n) {
        if (c.day.on) out.push({ id: 'day:' + day, at: at(day, c.day.time),
          title: hide ? t('Yliop: things planned today') : (o.n === 1 ? t('Today: 1 thing to do') : t('Today: {n} things to do', { n: o.n })),
          body: hide ? t('Open Yliop to see them.') : line(o), hash: 'today' });
        if (c.eve.on) out.push({ id: 'eve:' + day, at: at(U.iso(U.addDays(U.parse(day), -1)), c.eve.time),
          title: hide ? t('Yliop: things planned tomorrow') : (o.n === 1 ? t('Tomorrow: 1 thing to do') : t('Tomorrow: {n} things to do', { n: o.n })),
          body: hide ? t('Open Yliop to see them.') : line(o), hash: 'plans' });
      }
      for (const p of o.plans) {
        if (!p.data.time) continue;
        const own = p.data.remind; // '' / undefined = the general setting, -1 = none, n = minutes before
        const mins = own === -1 || own === '-1' ? null : own !== undefined && own !== '' ? Number(own) : c.before.on ? Number(c.before.minutes) : null;
        if (mins === null || isNaN(mins)) continue;
        const when = at(day, p.data.time) - mins * 60000;
        out.push({ id: 'plan:' + p.id + ':' + day + ':' + mins, at: when,
          title: hide ? t('Yliop: a plan is coming up') : p.title,
          body: hide ? t('Open Yliop to see it.') : (mins ? t('At {t} (in {m})', { t: p.data.time, m: minutesLabel(mins) }) : t('Now, at {t}', { t: p.data.time })) + (p.data.note ? ' — ' + String(p.data.note).slice(0, 120) : ''),
          hash: 'plans' });
      }
    }
    // In the Android app (scheduled while Yliop is closed): unpaid payments every day at the
    // "on the day" time until they are marked paid (on the PC and in the browser bills.js does it).
    if (mode === 'native' && window.Bills) {
      for (const x of Bills.due(today)) for (let i = 0; i <= days; i++) {
        const day = U.iso(U.addDays(today, i));
        out.push({ id: 'bill:' + x.b.id + ':' + x.key + ':' + day, at: at(day, c.day.time || '09:00'),
          title: hide ? t('Payment reminder') : t('To pay: {n}', { n: x.b.name }),
          body: hide ? t('You have a payment to make. Open Yliop to see it.') : t('{a} for {m}. Open Yliop and tap “Paid” when it is done.', { a: Bills.amountLabel(x.b), m: Bills.periodLabel(x.key) }), hash: 'today' });
      }
    }
    return out.filter(r => r.at > now - 60000).sort((a, b) => a.at - b.at).slice(0, 60);
  }
  function minutesLabel(m) {
    if (m >= 1440 && m % 1440 === 0) return tn(m / 1440, 'day', 'days');
    if (m >= 60 && m % 60 === 0) return tn(m / 60, 'hour', 'hours');
    return t('{n} min', { n: m });
  }

  // ---------- delivery ----------
  let mode = 'timer'; // 'native' when the Android app schedules them itself
  function push() {
    if (mode !== 'native') return;
    try { window.daybook.schedule(list(7)); } catch { }
  }
  const pushSoon = U.debounce(push, 1500);
  function tick() {
    if (mode !== 'timer' || !Store.settings().setupDone) return;
    const now = Date.now(), sent = Object.assign({}, Store.settings().remindSent || {});
    let changed = false;
    for (const r of list(1, now - 3 * 3600000)) {
      if (r.at > now || sent[r.id]) continue;
      if (now - r.at > 3 * 3600000) { sent[r.id] = 1; changed = true; continue; } // too late to be useful
      window.daybook.notify({ title: r.title, body: r.body, hash: r.hash }).catch(() => { });
      sent[r.id] = 1; changed = true;
    }
    if (changed) {
      const keep = {}; const cut = 'day:' + U.iso(U.addDays(new Date(), -3));
      for (const k of Object.keys(sent)) if (!k.startsWith('day:') || k >= cut) keep[k] = 1;
      Store.setSettings({ remindSent: Object.fromEntries(Object.entries(keep).slice(-300)) });
    }
  }
  async function start() {
    if (window.daybook.reminderCaps) {
      const caps = await window.daybook.reminderCaps().catch(() => null);
      if (caps && caps.schedule) mode = 'native';
    }
    if (mode === 'native') { push(); Store.on(() => pushSoon()); setInterval(push, 6 * 3600000); }
    else { setTimeout(tick, 4000); setInterval(tick, 30000); }
  }

  // ---------- settings card ----------
  const times = () => { const o = []; for (let h = 5; h <= 23; h++) for (const m of ['00', '30']) o.push(U.pad(h) + ':' + m); return o; };
  function card() {
    const { esc, icon } = U, c = conf();
    const sel = (id, val, opts) => `<select class="i" id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const tt = times().map(x => [x, x]);
    const native = mode === 'native';
    return `<div class="card" id="rem-card"><h2>${icon('bell')} ${esc(t('Reminders in advance'))}</h2>
      <p class="small muted">${esc(native ? t('This phone reminds you even with Yliop closed.') : U.WEB ? t('Reminders show while Yliop is open in this browser. The Yliop app for Android reminds you even when it is closed.') : t('Your computer reminds you while Yliop is open. With “Open Yliop when the computer starts” it is always there, minimised.'))}</p>
      <label class="choice"><input type="checkbox" id="r-day" ${c.day.on ? 'checked' : ''}>${esc(t('On the day, what there is to do'))}</label>
      <div class="rem-row"><span>${esc(t('at'))}</span>${sel('r-day-t', c.day.time, tt)}</div>
      <label class="choice"><input type="checkbox" id="r-eve" ${c.eve.on ? 'checked' : ''}>${esc(t('The evening before, what is coming tomorrow'))}</label>
      <div class="rem-row"><span>${esc(t('at'))}</span>${sel('r-eve-t', c.eve.time, tt)}</div>
      <label class="choice"><input type="checkbox" id="r-bef" ${c.before.on ? 'checked' : ''}>${esc(t('Before each plan with a time'))}</label>
      <div class="rem-row">${sel('r-bef-m', c.before.minutes, BEFORE.map(m => [m, m ? t('{x} before', { x: minutesLabel(m) }) : t('At the time')]))}</div>
      <p class="small muted">${esc(t('Each plan can also have its own reminder (open the plan). Payment reminders keep coming every day until you mark them paid.'))}</p>
      <div class="row"><button class="btn ghost" data-r-test>${esc(t('Send a test reminder'))}</button><span class="small muted" id="r-next"></span></div></div>`;
  }
  function bind(el) {
    const q = (s) => el.querySelector(s); if (!q('#rem-card')) return;
    const save = () => Store.setSettings({ reminders: {
      day: { on: q('#r-day').checked, time: q('#r-day-t').value },
      eve: { on: q('#r-eve').checked, time: q('#r-eve-t').value },
      before: { on: q('#r-bef').checked, minutes: Number(q('#r-bef-m').value) } } });
    ['#r-day', '#r-day-t', '#r-eve', '#r-eve-t', '#r-bef', '#r-bef-m'].forEach(s => { q(s).onchange = save; });
    q('[data-r-test]').onclick = async () => {
      const ok = await window.daybook.notify({ title: t('Yliop reminder'), body: t('This is how your reminders will look.'), hash: 'today' }).catch(() => false);
      if (!ok) U.toast(U.WEB ? t('Allow notifications first (Reminders card).') : t('Notifications are turned off for Yliop in the system settings.'));
    };
    const nx = list(7)[0];
    if (nx) q('#r-next').textContent = t('Next: {w}', { w: new Date(nx.at).toLocaleString(I18N.locale(), { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) });
  }
  // the per-plan choice in the plan form
  function planField(value) {
    const { esc } = U, v = value === undefined ? '' : String(value);
    const opts = [['', t('As in Settings')], ['-1', t('No reminder')], ...BEFORE.map(m => [String(m), m ? t('{x} before', { x: minutesLabel(m) }) : t('At the time')])];
    return `<label class="f">${esc(t('Remind me'))}<select class="i" name="remind">${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  }
  return { list, start, card, bind, planField, conf, mode: () => mode };
})();
