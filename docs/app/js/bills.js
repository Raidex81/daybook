// Fixed payments (car loan, rent, child support, insurance…): they live in a wallet as `bills`.
// Each one repeats every n days, weeks, months or years from its first date (moved back to the
// Friday before when it falls on a weekend, like most paydays, unless switched off). From then on Yliop shows it on Today and sends a computer
// notification once a day until the person marks it as paid. Paying adds the expense.
'use strict';
window.Bills = (() => {
  const key = (y, m0) => `${y}-${U.pad(m0 + 1)}`;
  const UNITS = ['day', 'week', 'month', 'year'];
  // How often a payment repeats: every n days / weeks / months / years (old payments: every month).
  const every = (b) => { const e = b.every || {}; return { n: Math.min(99, Math.max(1, Number(e.n) || 1)), unit: UNITS.includes(e.unit) ? e.unit : 'month' }; };
  const byMonth = (b) => ['month', 'year'].includes(every(b).unit);
  // Saturday or Sunday → the Friday before (like most paydays), unless switched off for this payment.
  function weekend(d, on) {
    if (on === false) return d;
    if (d.getDay() === 6) d.setDate(d.getDate() - 1); else if (d.getDay() === 0) d.setDate(d.getDate() - 2);
    return d;
  }
  function dueDate(y, m0, day, shift) {
    const last = new Date(y, m0 + 1, 0).getDate();
    return weekend(new Date(y, m0, Math.min(Math.max(1, day || 1), last)), shift);
  }
  // The first payment date (before any weekend move).
  function firstDate(b) {
    if (b.anchor) return U.parse(b.anchor);
    const [y, m] = String(b.start || Q.monthKey()).split('-').map(Number);
    return new Date(y, m - 1, Math.min(b.day || 1, new Date(y, m, 0).getDate()));
  }
  // Every payment date up to `until` (YYYY-MM-DD). Monthly/yearly ones are keyed by month (YYYY-MM),
  // the others by their date.
  function occurrences(b, until) {
    const out = [], e = every(b), f = firstDate(b);
    for (let i = 0; i < 4000; i++) {
      let k, d;
      if (byMonth(b)) {
        const mi = f.getMonth() + i * (e.unit === 'year' ? 12 * e.n : e.n);
        const y = f.getFullYear() + Math.floor(mi / 12), m0 = ((mi % 12) + 12) % 12;
        k = key(y, m0); d = dueDate(y, m0, b.day || f.getDate(), b.shift);
      } else {
        const raw = U.addDays(f, i * (e.unit === 'week' ? 7 * e.n : e.n));
        k = U.iso(raw); d = weekend(new Date(raw), b.shift);
      }
      const due = U.iso(d);
      if (due > until) break;
      out.push({ key: k, due });
    }
    return out;
  }

  // Unpaid payments whose date has arrived (the last 12 at most).
  function openCycles(bill, today = new Date()) {
    return occurrences(bill, U.iso(today)).filter(o => !(bill.paid || {})[o.key]).slice(-12);
  }
  // The next payment still to come.
  function next(bill, today = new Date()) {
    const td = U.iso(today);
    return occurrences(bill, U.iso(U.addDays(today, 800))).find(o => o.due > td && !(bill.paid || {})[o.key]) || null;
  }

  // Everything due now, across the wallets this person can edit.
  function due(today = new Date()) {
    const list = [];
    for (const w of Q.wallets()) {
      if (!Store.canEdit(w)) continue;
      for (const b of w.data.bills || []) for (const c of openCycles(b, today)) list.push({ w, b, ...c });
    }
    return list.sort((a, b) => a.due.localeCompare(b.due));
  }

  // "Novembro 2026" for monthly keys, "2 dez. 2026" for day/week keys.
  const monthLabel = (k) => { if (k.length > 7) return U.fmtDate(k, { day: 'numeric', month: 'short', year: 'numeric' }); const [y, m] = k.split('-').map(Number); return U.cap(U.monthName(m - 1)) + ' ' + y; };
  const everyLabel = (b) => { const e = every(b); const one = { day: 'Every day', week: 'Every week', month: 'Every month', year: 'Every year' }, many = { day: 'Every {n} days', week: 'Every {n} weeks', month: 'Every {n} months', year: 'Every {n} years' }; return e.n === 1 ? t(one[e.unit]) : t(many[e.unit], { n: e.n }); };
  const amountLabel = (b) => (b.min ? t('at least {x}', { x: U.money(b.amount) }) : U.money(b.amount));

  function markPaid(walletId, billId, k, amount, date) {
    Store.update(walletId, d => {
      const b = (d.bills || []).find(x => x.id === billId); if (!b) return;
      const entry = { id: U.uid(), ts: Date.now(), type: 'out', amount, category: b.category, date, note: `${b.name} (${monthLabel(k)})`, by: '' };
      (d.entries = d.entries || []).push(entry);
      b.paid = b.paid || {}; b.paid[k] = { date, amount, entry: entry.id };
    });
    U.toast(t('Paid: {x}', { x: U.money(amount) }));
  }

  function payModal(item) {
    const { esc, icon } = U; const { w, b, key: k } = item;
    U.modal(`<h2>${esc(b.name)} · ${esc(monthLabel(k))}</h2>
      <form class="stack" id="bpf">
        <p class="muted small">${esc(b.min ? t('Minimum {x}. Write what you actually paid.', { x: U.money(b.amount) }) : t('It is added to your expenses.'))}</p>
        <div class="fgrid">
          <label class="f">${esc(t('Amount'))}<input class="i" name="amount" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required value="${esc(String(b.amount).replace('.', ','))}"></label>
          <label class="f">${esc(t('Date'))}<input class="i" type="date" name="date" required value="${esc(U.iso())}"></label>
        </div>
        <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${icon('check')}${esc(t('Mark as paid'))}</button></div>
      </form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#bpf').onsubmit = (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        const amount = Math.round(parseFloat(String(f.get('amount')).replace(',', '.')) * 100) / 100;
        if (!(amount > 0)) return;
        if (b.min && amount < b.amount && !confirm(t('That is less than the minimum of {x}. Save anyway?', { x: U.money(b.amount) }))) return;
        U.closeModal(); markPaid(w.id, b.id, k, amount, f.get('date'));
      };
    });
  }

  function editModal(w, bill) {
    const { esc, icon } = U; const s = Store.settings();
    const today = new Date();
    const b = bill || { name: '', amount: '', min: false, day: 25, category: s.categories.includes(t('Bills')) ? t('Bills') : s.categories[0], every: { n: 1, unit: 'month' }, shift: true };
    const e = every(b);
    const first = bill ? U.iso(firstDate(bill)) : U.iso(new Date(today.getFullYear(), today.getMonth() + (today.getDate() > 25 ? 1 : 0), 25));
    const unitOpts = [['day', t('days')], ['week', t('weeks')], ['month', t('months')], ['year', t('years')]];
    U.modal(`<h2>${esc(bill ? t('Fixed payment') : t('New fixed payment'))}</h2>
      <form class="stack" id="bef">
        <label class="f">${esc(t('What'))}<input class="i" name="name" required maxlength="60" value="${esc(b.name)}" placeholder="${esc(t('e.g. Car payment, Rent'))}"></label>
        <div class="fgrid">
          <label class="f">${esc(t('Amount'))}<input class="i" name="amount" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required value="${esc(String(b.amount).replace('.', ','))}"></label>
          <label class="f">${esc(t('Category'))}<select class="i" name="category">${s.categories.map(c => `<option ${c === b.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        </div>
        <div class="fgrid">
          <label class="f">${esc(t('First payment on'))}<input class="i" type="date" name="first" required value="${esc(first)}"></label>
          <label class="f">${esc(t('Repeats every'))}<span class="row" style="gap:6px;flex-wrap:nowrap"><input class="i" name="n" type="number" min="1" max="99" required value="${e.n}" style="width:5.5em"><select class="i" name="unit">${unitOpts.map(([v, l]) => `<option value="${v}" ${v === e.unit ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></span></label>
        </div>
        <label class="choice"><input type="checkbox" name="min" ${b.min ? 'checked' : ''}>${esc(t('This is a minimum — I may pay more'))}</label>
        <label class="choice"><input type="checkbox" name="shift" ${b.shift !== false ? 'checked' : ''}>${esc(t('If it falls on a Saturday or Sunday, remind me on the Friday before'))}</label>
        <p class="small muted" id="bef-prev"></p>
        <div class="row">${bill ? `<button type="button" class="btn danger" data-del>${icon('trash')}${esc(t('Delete'))}</button>` : ''}<span class="sp"></span><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div>
      </form>`, (c) => {
      const form = c.querySelector('#bef');
      const read = () => { const f = new FormData(form); const fd = String(f.get('first') || U.iso()); return { anchor: fd, day: U.parse(fd).getDate(), start: fd.slice(0, 7), every: { n: Math.min(99, Math.max(1, Number(f.get('n')) || 1)), unit: f.get('unit') }, shift: !!f.get('shift') }; };
      // Show the next three dates, so the person sees what the rule means.
      const preview = () => { const r = read(); const list = occurrences(r, U.iso(U.addDays(U.parse(r.anchor), 1200))).slice(0, 3); c.querySelector('#bef-prev').textContent = t('Next reminders: {d}', { d: list.map(o => U.fmtDate(o.due, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })).join(' · ') }) + '. ' + t('Yliop reminds you every day until you mark it as paid.'); };
      form.addEventListener('input', preview); form.addEventListener('change', preview); preview();
      c.querySelector('[data-x]').onclick = U.closeModal;
      const del = c.querySelector('[data-del]');
      if (del) del.onclick = () => { U.closeModal(); Store.update(w.id, d => { d.bills = (d.bills || []).filter(x => x.id !== bill.id); }); U.toast(t('Deleted')); };
      form.onsubmit = (ev) => {
        ev.preventDefault(); const f = new FormData(form);
        const amount = Math.round(parseFloat(String(f.get('amount')).replace(',', '.')) * 100) / 100;
        if (!(amount > 0)) return;
        const patch = Object.assign({ name: String(f.get('name')).trim(), amount, category: f.get('category'), min: !!f.get('min') }, read());
        Store.update(w.id, d => {
          d.bills = d.bills || [];
          const ex = bill && d.bills.find(x => x.id === bill.id);
          if (ex) Object.assign(ex, patch); else d.bills.push(Object.assign({ id: U.uid(), paid: {} }, patch));
        });
        U.closeModal();
        if (!bill) window.daybook.autoStart && window.daybook.autoStart.get().then(on => { if (!on && !Store.settings().autoStartSet) { Store.setSettings({ autoStartSet: true }); window.daybook.autoStart.set(true); U.toast(t('Yliop now opens when the computer starts, so it can remind you.')); } }).catch(() => {});
      };
    });
  }

  // Card for the Expenses page: every monthly payment of this wallet and where it stands.
  function card(w, ro) {
    const { esc, icon } = U; const bills = w.data.bills || [];
    const rows = bills.map(b => {
      const open = openCycles(b), nx = next(b);
      const st = open.length ? `<span class="pill bill-due">${esc(t('To pay'))} · ${esc(monthLabel(open[0].key))}</span>` : nx ? `<span class="pill">${esc(t('Next: {d}', { d: U.fmtDate(nx.due, { day: 'numeric', month: 'short' }) }))}</span>` : `<span class="pill bill-ok">${esc(t('Paid'))}</span>`;
      return `<li class="bill"><div><b>${esc(b.name)}</b><small class="muted">${esc(amountLabel(b))} · ${esc(everyLabel(b))} · ${esc(b.category)}</small><span class="bill-st">${st}</span></div><span class="sp"></span>
        ${!ro && open.length ? `<button class="btn pri small" data-bill-pay="${esc(b.id)}" data-k="${esc(open[0].key)}">${icon('check')}${esc(t('Paid'))}</button>` : ''}
        ${ro ? '' : `<button class="icon-btn" data-bill-edit="${esc(b.id)}" aria-label="${esc(t('Edit'))}">${icon('edit')}</button>`}</li>`;
    }).join('');
    return `<div class="card"><h3>${icon('repeat')} ${esc(t('Fixed payments'))}<span class="sp"></span>${ro ? '' : `<button class="btn ghost small" data-bill-new>${icon('plus')}${esc(t('Add'))}</button>`}</h3>
      ${bills.length ? `<ul class="bills">${rows}</ul>` : `<p class="muted small">${esc(t('Car payment, rent, money for the kids, insurance… Every month, every 2 months, every year — Yliop reminds you until it is paid.'))}</p>`}</div>`;
  }

  // Card for Today: only what is due now.
  function todayCard() {
    const { esc, icon } = U; const list = due();
    if (!list.length) return '';
    return `<div class="card bill-alert"><h3>${icon('wallet')} ${esc(t('Payments to make'))}</h3><ul class="bills">${list.map(x => `<li class="bill"><div><b>${esc(x.b.name)}</b><small class="muted">${esc(amountLabel(x.b))} · ${esc(monthLabel(x.key))}</small></div><span class="sp"></span>
      <button class="btn pri small" data-bill-pay="${esc(x.b.id)}" data-k="${esc(x.key)}" data-w="${esc(x.w.id)}">${icon('check')}${esc(t('Paid'))}</button></li>`).join('')}</ul></div>`;
  }

  function bind(el, walletId) {
    el.querySelectorAll('[data-bill-pay]').forEach(b => b.onclick = () => {
      const w = Store.get(b.dataset.w || walletId); if (!w) return;
      const bill = (w.data.bills || []).find(x => x.id === b.dataset.billPay); if (!bill) return;
      payModal({ w, b: bill, key: b.dataset.k });
    });
    el.querySelectorAll('[data-bill-edit]').forEach(b => b.onclick = () => { const w = Store.get(walletId); const bill = w && (w.data.bills || []).find(x => x.id === b.dataset.billEdit); if (bill) editModal(w, bill); });
    const nb = el.querySelector('[data-bill-new]'); if (nb) nb.onclick = () => { const w = Store.get(walletId); if (w) editModal(w, null); };
  }

  // Computer notifications: once a day for each payment that is still open.
  function notify() {
    if (!window.daybook.notify || !Store.settings().setupDone) return;
    const today = U.iso(), sent = Object.assign({}, Store.settings().billNotified || {});
    let changedAny = false;
    for (const x of due()) {
      const id = x.b.id + ':' + x.key;
      if (sent[id] === today) continue;
      // With a PIN lock, the notification says only that something is due: no names, no amounts.
      const discreet = window.Lock && Lock.state().enabled && Lock.state().hide;
      window.daybook.notify(discreet ? { title: t('Payment reminder'), body: t('You have a payment to make. Open Yliop to see it.'), hash: 'today' }
        : { title: t('To pay: {n}', { n: x.b.name }), body: t('{a} for {m}. Open Yliop and tap “Paid” when it is done.', { a: amountLabel(x.b), m: monthLabel(x.key) }), hash: 'today' }).catch(() => {});
      sent[id] = today; changedAny = true;
    }
    if (changedAny) Store.setSettings({ billNotified: sent });
  }
  // The first time this computer sees monthly payments (also ones added on another computer),
  // make Yliop open with Windows so the reminders arrive. Once only: the person can switch it off.
  function ensureAutoStart() {
    const s = Store.settings();
    if (s.autoStartSet || !due().length && !Q.wallets().some(w => (w.data.bills || []).length) || !window.daybook.autoStart) return;
    Store.setSettings({ autoStartSet: true });
    window.daybook.autoStart.set(true).catch(() => {});
  }
  function start() {
    setTimeout(() => { ensureAutoStart(); notify(); }, 20000); // after the first cloud sync
    setInterval(() => { ensureAutoStart(); notify(); }, 30 * 60 * 1000);
  }

  // What comes next, for the desktop widget: payments due now first, then the next dates.
  function upcoming(days = 60, today = new Date()) {
    const td = U.iso(today), until = U.iso(U.addDays(today, days)), out = [];
    for (const w of Q.wallets()) {
      if (!Store.canEdit(w)) continue;
      for (const b of w.data.bills || []) {
        for (const c of openCycles(b, today)) out.push({ w, b, ...c, now: true });
        const nx = next(b, today); if (nx && nx.due <= until) out.push({ w, b, ...nx, now: false });
      }
    }
    return out.sort((a, b) => (a.now === b.now ? a.due.localeCompare(b.due) : a.now ? -1 : 1));
  }

  return { dueDate, occurrences, openCycles, next, due, upcoming, markPaid, payModal, card, todayCard, bind, notify, start, editModal, ensureAutoStart, amountLabel, periodLabel: monthLabel, everyLabel };
})();
