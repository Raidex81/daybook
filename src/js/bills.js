// Monthly payments (car loan, rent, child support…): they live in a wallet as `bills`.
// Each one falls due on a day of the month (moved back to the Friday before when that day is a
// weekend, like most paydays). From then on Yliop shows it on Today and sends a computer
// notification once a day until the person marks it as paid. Paying adds the expense.
'use strict';
window.Bills = (() => {
  const key = (y, m0) => `${y}-${U.pad(m0 + 1)}`;

  // Day `day` of the month, or the Friday before it when that falls on Saturday or Sunday.
  function dueDate(y, m0, day) {
    const last = new Date(y, m0 + 1, 0).getDate();
    const d = new Date(y, m0, Math.min(Math.max(1, day || 1), last));
    if (d.getDay() === 6) d.setDate(d.getDate() - 1);
    else if (d.getDay() === 0) d.setDate(d.getDate() - 2);
    return d;
  }

  // Unpaid months of one bill, from its first month up to now, whose due date has arrived.
  function openCycles(bill, today = new Date()) {
    const out = [];
    const [sy, sm] = String(bill.start || Q.monthKey(today)).split('-').map(Number);
    let y = sy, m0 = sm - 1;
    const endKey = Q.monthKey(today);
    for (let n = 0; n < 36 && key(y, m0) <= endKey; n++) {
      const k = key(y, m0), due = dueDate(y, m0, bill.day);
      if (!(bill.paid || {})[k] && U.iso(due) <= U.iso(today)) out.push({ key: k, due: U.iso(due) });
      m0++; if (m0 > 11) { m0 = 0; y++; }
    }
    return out;
  }

  function next(bill, today = new Date()) {
    let y = today.getFullYear(), m0 = today.getMonth();
    for (let n = 0; n < 3; n++) {
      const k = key(y, m0), due = dueDate(y, m0, bill.day);
      if (!(bill.paid || {})[k] && U.iso(due) > U.iso(today)) return { key: k, due: U.iso(due) };
      m0++; if (m0 > 11) { m0 = 0; y++; }
    }
    return null;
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

  const monthLabel = (k) => { const [y, m] = k.split('-').map(Number); return U.cap(U.monthName(m - 1)) + ' ' + y; };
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
    const b = bill || { name: '', amount: '', min: false, day: 25, category: s.categories.includes(t('Bills')) ? t('Bills') : s.categories[0] };
    U.modal(`<h2>${esc(bill ? t('Monthly payment') : t('New monthly payment'))}</h2>
      <form class="stack" id="bef">
        <label class="f">${esc(t('What'))}<input class="i" name="name" required maxlength="60" value="${esc(b.name)}" placeholder="${esc(t('e.g. Car payment, Rent'))}"></label>
        <div class="fgrid">
          <label class="f">${esc(t('Amount'))}<input class="i" name="amount" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required value="${esc(String(b.amount).replace('.', ','))}"></label>
          <label class="f">${esc(t('Remind me from day'))}<input class="i" name="day" type="number" min="1" max="31" required value="${esc(String(b.day))}"></label>
          <label class="f">${esc(t('Category'))}<select class="i" name="category">${s.categories.map(c => `<option ${c === b.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        </div>
        <label class="choice"><input type="checkbox" name="min" ${b.min ? 'checked' : ''}>${esc(t('This is a minimum — I may pay more'))}</label>
        <p class="small muted">${esc(t('If that day is a Saturday or Sunday, the reminder starts on the Friday before (like most paydays). Yliop reminds you every day until you mark it as paid.'))}</p>
        <div class="row">${bill ? `<button type="button" class="btn danger" data-del>${icon('trash')}${esc(t('Delete'))}</button>` : ''}<span class="sp"></span><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div>
      </form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      const del = c.querySelector('[data-del]');
      if (del) del.onclick = () => { U.closeModal(); Store.update(w.id, d => { d.bills = (d.bills || []).filter(x => x.id !== bill.id); }); U.toast(t('Deleted')); };
      c.querySelector('#bef').onsubmit = (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        const amount = Math.round(parseFloat(String(f.get('amount')).replace(',', '.')) * 100) / 100;
        if (!(amount > 0)) return;
        const patch = { name: String(f.get('name')).trim(), amount, day: Math.min(31, Math.max(1, Number(f.get('day')) || 1)), category: f.get('category'), min: !!f.get('min') };
        Store.update(w.id, d => {
          d.bills = d.bills || [];
          const ex = bill && d.bills.find(x => x.id === bill.id);
          if (ex) Object.assign(ex, patch); else d.bills.push(Object.assign({ id: U.uid(), start: Q.monthKey(), paid: {} }, patch));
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
      return `<li class="bill"><div><b>${esc(b.name)}</b><small class="muted">${esc(amountLabel(b))} · ${esc(b.category)}</small><span class="bill-st">${st}</span></div><span class="sp"></span>
        ${!ro && open.length ? `<button class="btn pri small" data-bill-pay="${esc(b.id)}" data-k="${esc(open[0].key)}">${icon('check')}${esc(t('Paid'))}</button>` : ''}
        ${ro ? '' : `<button class="icon-btn" data-bill-edit="${esc(b.id)}" aria-label="${esc(t('Edit'))}">${icon('edit')}</button>`}</li>`;
    }).join('');
    return `<div class="card"><h3>${icon('repeat')} ${esc(t('Monthly payments'))}<span class="sp"></span>${ro ? '' : `<button class="btn ghost small" data-bill-new>${icon('plus')}${esc(t('Add'))}</button>`}</h3>
      ${bills.length ? `<ul class="bills">${rows}</ul>` : `<p class="muted small">${esc(t('Car payment, rent, money for the kids… Yliop reminds you every month until it is paid.'))}</p>`}</div>`;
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
      window.daybook.notify({ title: t('To pay: {n}', { n: x.b.name }), body: t('{a} for {m}. Open Yliop and tap “Paid” when it is done.', { a: amountLabel(x.b), m: monthLabel(x.key) }), hash: 'today' }).catch(() => {});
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

  return { dueDate, openCycles, next, due, markPaid, card, todayCard, bind, notify, start, editModal, ensureAutoStart };
})();
