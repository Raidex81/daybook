// View: Expenses — wallets (shareable), monthly budget, categories and charts.
'use strict';
let walletSel = null, moneyMonth = null, entryType = 'out';
// Search & filter for the entries list (kept while moving between months).
const moneyFilter = { q: '', cat: '', type: '', scope: 'month', from: '', to: '', min: '', max: '' };
const CAT_COLORS = ['#2f6fed', '#e8930c', '#2e9e5b', '#0f9d8a', '#e5534b', '#7c5ce6', '#d6458f', '#475569', '#b7791f', '#3a86c8', '#8a94a6'];

function ensureWallet() {
  let ws = Q.wallets();
  if (!ws.length) ws = [Store.create('wallet', t('My expenses'), { budget: 0, entries: [], order: 0 })];
  if (!walletSel || !ws.find(w => w.id === walletSel)) walletSel = ws[0].id;
  return ws;
}
function monthTotals(w, mk) {
  let out = 0, inc = 0; const cats = {};
  for (const e of w.data.entries || []) {
    if (!e.date.startsWith(mk)) continue;
    const a = +e.amount || 0;
    if (e.type === 'in') inc += a; else { out += a; cats[e.category] = (cats[e.category] || 0) + a; }
  }
  return { out, inc, cats };
}

V.money = {
  title: () => t('Expenses'),
  sub: () => t('Everything adds up on its own'),
  render(el) {
    const { esc, icon, money } = U;
    const ws = ensureWallet();
    const w = Store.get(walletSel);
    if (!moneyMonth) moneyMonth = Q.monthKey();
    const [yy, mm] = moneyMonth.split('-').map(Number);
    const tot = monthTotals(w, moneyMonth);
    const budget = +w.data.budget || 0;
    const pct = budget ? Math.min(100, Math.round(tot.out / budget * 100)) : 0;
    const cats = Object.entries(tot.cats).sort((a, b) => b[1] - a[1]);
    const maxCat = cats.length ? cats[0][1] : 1;
    const entries = (w.data.entries || []).filter(e => e.date.startsWith(moneyMonth)).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
    const s = Store.settings();
    const ro = !Store.canEdit(w);
    const catList = entryType === 'in' ? D.INCOME_CATS.map(c => t(c)) : s.categories;
    const colorOf = (c) => CAT_COLORS[Math.max(0, s.categories.indexOf(c)) % CAT_COLORS.length];

    el.innerHTML = `
      <div class="toolbar">
        <div class="seg" role="tablist">${ws.map(x => `<button class="${x.id === walletSel ? 'on' : ''}" data-w="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>
        <button class="icon-btn" data-new-w title="${esc(t('New wallet'))}" aria-label="${esc(t('New wallet'))}">${icon('plus')}</button>
        ${UI.shareBadge(w)}<span class="sp"></span>
        <button class="icon-btn" data-mm="-1" aria-label="${esc(t('Previous month'))}">${icon('left')}</button>
        <button class="btn month-pick" data-mpick aria-haspopup="dialog" title="${esc(t('Choose a month'))}">${icon('calendar')}<strong>${esc(U.monthName(mm - 1))} ${yy}</strong><span aria-hidden="true">▾</span></button>
        <button class="icon-btn" data-mm="1" aria-label="${esc(t('Next month'))}">${icon('right')}</button>
        ${moneyMonth !== Q.monthKey() ? `<button class="btn ghost small" data-mnow>${esc(t('This month'))}</button>` : ''}
        ${Store.mine(w) ? UI.shareBtn(w) : ''}
        <button class="icon-btn" data-csv title="${esc(t('Export for Excel / Google Sheets'))}" aria-label="${esc(t('Export'))}">${icon('down')}</button>
        ${Store.mine(w) ? `<button class="icon-btn" data-edit-w title="${esc(t('Rename or delete wallet'))}" aria-label="${esc(t('Edit'))}">${icon('edit')}</button>` : UI.delBtn(w)}
      </div>
      <div class="cols">
        <div class="stack">
          <div class="card tape" style="--c:var(--leaf)">
            <div class="row" style="align-items:flex-end"><div><small class="muted">${esc(t('Spent'))}</small><div class="big">${esc(money(tot.out))}</div></div><span class="sp"></span>
              <div class="num"><small class="muted">${esc(t('Income'))}</small><div><b class="amt-in">${esc(money(tot.inc))}</b></div></div>
              <div class="num"><small class="muted">${esc(t('Balance'))}</small><div><b>${esc(money(tot.inc - tot.out))}</b></div></div></div>
            ${budget ? `<div class="meter ${tot.out > budget ? 'over' : ''}"><i style="width:${pct}%"></i></div><div class="small muted">${esc(tot.out > budget ? t('{x} over the budget of {b}', { x: money(tot.out - budget), b: money(budget) }) : t('{x} left of {b}', { x: money(budget - tot.out), b: money(budget) }))}</div>` : ''}
            ${ro ? '' : `<button class="btn ghost small" data-budget style="margin-top:6px;padding:0 6px">${esc(budget ? t('Change monthly budget') : t('Set a monthly budget'))}</button>`}
          </div>
          ${ro ? '' : `<form class="card" id="ef"><h3>${esc(t('Add'))}<span class="sp"></span><span class="seg"><button type="button" class="${entryType === 'out' ? 'on' : ''}" data-type="out">${esc(t('Expense'))}</button><button type="button" class="${entryType === 'in' ? 'on' : ''}" data-type="in">${esc(t('Income'))}</button></span></h3>
            <div class="fgrid">
              <label class="f">${esc(t('Amount'))} (${esc(s.currency)})<input class="i" name="amount" type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required placeholder="0,00" autocomplete="off"></label>
              <label class="f">${esc(t('Category'))}<select class="i" name="category">${catList.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
              <label class="f">${esc(t('Date'))}<input class="i" type="date" name="date" value="${moneyMonth === Q.monthKey() ? U.iso() : moneyMonth + '-01'}" required></label>
            </div>
            <div class="add-row"><input class="i" name="note" maxlength="140" placeholder="${esc(t('What was it? (optional)'))}"><button class="btn pri">${icon('plus')}${esc(t('Add'))}</button></div>
          </form>`}
          <div class="card" id="ecard">
            <div class="efilter">
              <label class="esearch">${icon('search')}<input class="i" id="f-q" type="search" placeholder="${esc(t('Search: shop, note, category, amount…'))}" value="${esc(moneyFilter.q)}" aria-label="${esc(t('Search expenses'))}"></label>
              <select class="i" id="f-scope" aria-label="${esc(t('Period'))}">
                <option value="month">${esc(U.monthName(mm - 1) + ' ' + yy)}</option>
                <option value="year">${esc(t('All of {y}', { y: yy }))}</option>
                <option value="all">${esc(t('All time'))}</option>
                <option value="range">${esc(t('Between dates…'))}</option>
              </select>
              <select class="i" id="f-cat" aria-label="${esc(t('Category'))}"><option value="">${esc(t('All categories'))}</option>${allCats(w, s).map(c => `<option>${esc(c)}</option>`).join('')}</select>
              <select class="i" id="f-type" aria-label="${esc(t('Type'))}"><option value="">${esc(t('Expenses and income'))}</option><option value="out">${esc(t('Only expenses'))}</option><option value="in">${esc(t('Only income'))}</option></select>
              <button type="button" class="btn ghost small" id="f-more" aria-expanded="false">${esc(t('More filters'))}</button>
            </div>
            <div class="efilter more" id="f-morebox" hidden>
              <label class="f">${esc(t('From'))}<input class="i" type="date" id="f-from" value="${esc(moneyFilter.from)}"></label>
              <label class="f">${esc(t('To'))}<input class="i" type="date" id="f-to" value="${esc(moneyFilter.to)}"></label>
              <label class="f">${esc(t('Amount from'))}<input class="i" id="f-min" inputmode="decimal" placeholder="0" value="${esc(moneyFilter.min)}"></label>
              <label class="f">${esc(t('Amount up to'))}<input class="i" id="f-max" inputmode="decimal" placeholder="∞" value="${esc(moneyFilter.max)}"></label>
              <button type="button" class="btn ghost small" id="f-clear">${esc(t('Clear filters'))}</button>
            </div>
            <div id="elist"></div>
          </div>
        </div>
        <div class="stack">
          ${Bills.card(w, ro)}
          <div class="card"><h3>${esc(t('By category'))}</h3>
            ${cats.length ? `<div class="bars">${cats.map(([c, v]) => `<div class="b" style="--c:${colorOf(c)}"><span>${esc(c)}</span><span class="track"><span class="fill" style="width:${Math.max(3, v / maxCat * 100)}%;display:block"></span></span><span class="num">${esc(money(v))}</span></div>`).join('')}</div>` : `<p class="muted">${esc(t('Your spending by category shows here.'))}</p>`}
          </div>
          <div class="card"><h3>${esc(t('Last 6 months'))}<span class="sp"></span><span class="small muted"><span style="color:#e5534b">■</span> ${esc(t('Spent'))} <span style="color:var(--leaf)">■</span> ${esc(t('Income'))}</span></h3><div class="fig" id="mfig"><svg></svg></div></div>
        </div>
      </div>`;

    el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { walletSel = b.dataset.w; V.money.render(el); });
    el.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { const d = new Date(yy, mm - 1 + Number(b.dataset.mm), 1); moneyMonth = Q.monthKey(d); V.money.render(el); });
    const goMonth = (k) => { moneyMonth = k; V.money.render(el); };
    const mnow = el.querySelector('[data-mnow]'); if (mnow) mnow.onclick = () => goMonth(Q.monthKey());
    el.querySelector('[data-mpick]').onclick = () => pickMonth(w, moneyMonth, goMonth);
    el.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { entryType = b.dataset.type; V.money.render(el); });
    el.querySelector('[data-new-w]').onclick = () => promptText(t('New wallet'), t('e.g. Household, Holidays, Kids'), '', (v) => { const n = Store.create('wallet', v, { budget: 0, entries: [], order: ws.length }); walletSel = n.id; });
    const ew = el.querySelector('[data-edit-w]');
    if (ew) ew.onclick = () => U.modal(`<h2>${esc(t('Wallet'))}</h2><form class="stack" id="wf"><label class="f">${esc(t('Name'))}<input class="i" name="n" value="${esc(w.title)}" maxlength="60" required></label>
      <div class="row"><button type="button" class="btn danger" data-del-w>${icon('trash')}${esc(t('Delete wallet'))}</button><span class="sp"></span><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div></form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#wf').onsubmit = (e) => { e.preventDefault(); Store.update(w.id, { title: new FormData(e.target).get('n') }); U.closeModal(); };
      c.querySelector('[data-del-w]').onclick = async () => { U.closeModal(); if (await U.ask(t('Delete this wallet?'), t('All its entries will be deleted too.'))) { const undo = Store.remove(w.id); walletSel = null; U.toast(t('Wallet deleted'), { label: t('Undo'), run: undo }); } };
    });
    const bb = el.querySelector('[data-budget]');
    if (bb) bb.onclick = () => promptText(t('Monthly budget'), '0', String(budget || ''), (v) => Store.update(w.id, d => { d.budget = Math.max(0, parseFloat(v.replace(',', '.')) || 0); }), 'number');
    const ef = el.querySelector('#ef');
    if (ef) ef.onsubmit = (e) => {
      e.preventDefault(); const f = new FormData(ef);
      const amount = Math.round(parseFloat(String(f.get('amount')).replace(',', '.')) * 100) / 100;
      if (!(amount > 0)) return;
      const by = (w.shares || []).length || !Store.mine(w) ? (Store.settings().name || '') : '';
      Store.update(w.id, d => { (d.entries = d.entries || []).push({ id: U.uid(), ts: Date.now(), type: entryType, amount, category: f.get('category'), date: f.get('date'), note: f.get('note') || '', by }); });
      U.toast(t('Added {x}', { x: U.money(amount) }));
    };
    // ----- entries list with search & filters -----
    const F = moneyFilter, listEl = el.querySelector('#elist');
    const fsel = (id, v) => { const x = el.querySelector(id); if (x) x.value = v; };
    fsel('#f-scope', F.scope); fsel('#f-cat', F.cat); fsel('#f-type', F.type);
    const moreBox = el.querySelector('#f-morebox'), moreBtn = el.querySelector('#f-more');
    const showMore = (on) => { moreBox.hidden = !on; moreBtn.setAttribute('aria-expanded', String(on)); moreBtn.classList.toggle('on', on); };
    showMore(F.scope === 'range' || !!F.min || !!F.max);
    const drawList = () => {
      const list = filterEntries(w, F, moneyMonth);
      const filtered = F.q || F.cat || F.type || F.scope !== 'month' || F.min || F.max;
      const out = list.filter(e => e.type !== 'in').reduce((a, e) => a + (+e.amount || 0), 0), inc = list.filter(e => e.type === 'in').reduce((a, e) => a + (+e.amount || 0), 0);
      const title = !filtered ? (moneyMonth === Q.monthKey() ? t('This month') : U.monthName(mm - 1) + ' ' + yy) : t('Results');
      const showYear = F.scope !== 'month';
      listEl.innerHTML = `<h3>${esc(title)}<span class="sp"></span><span class="pill">${esc(tn(list.length, 'entry', 'entries'))}</span></h3>
        ${filtered && list.length ? `<p class="esum">${out ? `<span class="amt-out">−${esc(money(out))}</span>` : ''}${inc ? `<span class="amt-in">+${esc(money(inc))}</span>` : ''}</p>` : ''}
        ${list.length ? `<div class="scroll"><table class="t etable"><thead><tr><th>${esc(t('Date'))}</th><th>${esc(t('Category'))}</th><th>${esc(t('Note'))}</th><th class="num">${esc(t('Amount'))}</th><th></th></tr></thead><tbody>
          ${list.slice(0, 500).map(e => `<tr${ro ? '' : ` class="erow" data-ed-e="${esc(e.id)}" tabindex="0" title="${esc(t('Edit'))}"`}><td>${esc(U.fmtDate(e.date, showYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }))}</td>
            <td>${ro ? `<span class="pill" style="border-color:${colorOf(e.category)}">${esc(e.category)}</span>` : `<button type="button" class="pill pill-btn" data-cat-e="${esc(e.id)}" style="border-color:${colorOf(e.category)}" title="${esc(t('Change category'))}">${esc(e.category)} <span aria-hidden="true">▾</span></button>`}</td>
            <td>${esc(e.note || '')}${e.by ? ` <span class="small muted">· ${esc(e.by)}</span>` : ''}</td>
            <td class="num ${e.type === 'in' ? 'amt-in' : 'amt-out'}">${e.type === 'in' ? '+' : '−'}${esc(money(e.amount))}</td>
            <td class="eact">${ro ? '' : `<button class="icon-btn" data-ed-b="${esc(e.id)}" aria-label="${esc(t('Edit'))}">${icon('edit')}</button><button class="icon-btn" data-rm-e="${esc(e.id)}" aria-label="${esc(t('Delete'))}">${icon('trash')}</button>`}</td></tr>`).join('')}
        </tbody></table></div>${list.length > 500 ? `<p class="small muted">${esc(t('Showing the first 500. Narrow the search to see the rest.'))}</p>` : ''}`
        : `<p class="muted">${esc(filtered ? t('Nothing matches. Try other words or a longer period.') : t('Nothing recorded this month.'))}</p>`}`;
      listEl.querySelectorAll('[data-rm-e]').forEach(b => b.onclick = (ev) => {
        ev.stopPropagation(); let removed;
        Store.update(w.id, d => { const i = d.entries.findIndex(x => x.id === b.dataset.rmE); removed = d.entries.splice(i, 1)[0]; });
        U.toast(t('Entry deleted'), { label: t('Undo'), run: () => Store.update(w.id, d => d.entries.push(removed)) });
      });
      listEl.querySelectorAll('[data-cat-e]').forEach(b => b.onclick = (ev) => { ev.stopPropagation(); quickCategory(w, b.dataset.catE, b); });
      listEl.querySelectorAll('[data-ed-b]').forEach(b => b.onclick = (ev) => { ev.stopPropagation(); editEntry(w, b.dataset.edB); });
      listEl.querySelectorAll('[data-ed-e]').forEach(r => { r.onclick = () => editEntry(w, r.dataset.edE); r.onkeydown = (ev) => { if (ev.key === 'Enter') editEntry(w, r.dataset.edE); }; });
    };
    const bindF = (id, key, ev = 'change') => { const x = el.querySelector(id); if (x) x.addEventListener(ev, () => { F[key] = x.value.trim(); if (key === 'scope') showMore(F.scope === 'range' || !moreBox.hidden); if ((key === 'from' || key === 'to') && F[key]) { F.scope = 'range'; fsel('#f-scope', 'range'); } drawList(); }); };
    bindF('#f-q', 'q', 'input'); bindF('#f-scope', 'scope'); bindF('#f-cat', 'cat'); bindF('#f-type', 'type');
    bindF('#f-from', 'from'); bindF('#f-to', 'to'); bindF('#f-min', 'min', 'input'); bindF('#f-max', 'max', 'input');
    moreBtn.onclick = () => showMore(moreBox.hidden);
    el.querySelector('#f-clear').onclick = () => { Object.assign(F, { q: '', cat: '', type: '', scope: 'month', from: '', to: '', min: '', max: '' }); V.money.render(el); };
    drawList();
    el.querySelector('[data-csv]').onclick = () => exportExpenses(w);
    Bills.bind(el, w.id);

    // 6-month column chart, drawn at real size.
    const fig = el.querySelector('#mfig'), svg = fig.querySelector('svg');
    const months = Array.from({ length: 6 }, (_, k) => { const d = new Date(yy, mm - 6 + k, 1); return { d, k: Q.monthKey(d), ...monthTotals(w, Q.monthKey(d)) }; });
    const draw = () => {
      const W = fig.clientWidth, H = fig.clientHeight; if (!W) return;
      const max = Math.max(1, ...months.map(m => Math.max(m.out, m.inc)));
      const padB = 26, padT = 18, gw = W / 6, bw = Math.min(26, gw / 3.2);
      const y = (v) => H - padB - (v / max) * (H - padB - padT);
      svg.innerHTML = `<line x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}" stroke="var(--line)" stroke-width="1"/>` + months.map((m, i) => {
        const cx = gw * i + gw / 2;
        return `<g data-goto="${m.k}" class="mbar${m.k === moneyMonth ? ' on' : ''}"><rect class="mbar-hit" x="${gw * i + 2}" y="0" width="${gw - 4}" height="${H}" rx="8"/><rect x="${cx - bw - 2}" y="${y(m.out)}" width="${bw}" height="${H - padB - y(m.out)}" rx="5" fill="#e5534b"><title>${U.esc(U.money(m.out))}</title></rect>
          <rect x="${cx + 2}" y="${y(m.inc)}" width="${bw}" height="${H - padB - y(m.inc)}" rx="5" fill="var(--leaf)"><title>${U.esc(U.money(m.inc))}</title></rect>
          <text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--ink2)">${U.esc(U.monthName(m.d.getMonth(), 'short').replace('.', ''))}</text>
          ${W > 420 && m.out ? `<text x="${cx - bw / 2 - 2}" y="${y(m.out) - 5}" text-anchor="middle" font-size="10.5" fill="var(--ink2)">${Math.round(m.out)}</text>` : ''}</g>`;
      }).join('');
    };
    svg.onclick = (e) => { const r = e.target.closest('[data-goto]'); if (r && r.dataset.goto !== moneyMonth) { moneyMonth = r.dataset.goto; V.money.render(el); } };
    const ro2 = new ResizeObserver(draw); ro2.observe(fig); draw();
  }
};

// Every category in use in this wallet plus the ones in Settings (so old ones can still be found).
function allCats(w, s) {
  const set = new Set([...(s.categories || []), ...D.INCOME_CATS.map(c => t(c))]);
  for (const e of w.data.entries || []) if (e.category) set.add(e.category);
  return [...set];
}
const fold = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/c(?=[tç])|p(?=[tç])/g, ''); // old and new spelling match (electricidade = eletricidade)
const num = (x) => { const n = parseFloat(String(x).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
function filterEntries(w, F, month) {
  const words = fold(F.q).split(/\s+/).filter(Boolean);
  const min = num(F.min), max = num(F.max), y = month.slice(0, 4);
  return (w.data.entries || []).filter(e => {
    if (F.scope === 'month' && !e.date.startsWith(month)) return false;
    if (F.scope === 'year' && !e.date.startsWith(y)) return false;
    if (F.scope === 'range' && ((F.from && e.date < F.from) || (F.to && e.date > F.to))) return false;
    if (F.cat && e.category !== F.cat) return false;
    if (F.type && (e.type === 'in' ? 'in' : 'out') !== F.type) return false;
    const a = +e.amount || 0;
    if (min !== null && a < min) return false;
    if (max !== null && a > max) return false;
    if (words.length) {
      const hay = fold([e.note, e.category, e.by, e.date, U.fmtDate(e.date, { day: 'numeric', month: 'long', year: 'numeric' }), U.money(a), a.toFixed(2), a.toFixed(2).replace('.', ',')].join(' '));
      if (!words.every(wd => hay.includes(wd))) return false;
    }
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
}
function catOptions(w, type, current) {
  const s = Store.settings();
  const base = type === 'in' ? D.INCOME_CATS.map(c => t(c)) : (s.categories || []);
  return current && !base.includes(current) ? [...base, current] : base;
}
// Click the category of an entry: pick another one right there.
function quickCategory(w, id, anchor) {
  const e = (w.data.entries || []).find(x => x.id === id); if (!e) return;
  const { esc } = U;
  U.modal(`<h2>${esc(t('Change category'))}</h2><p class="muted">${esc(U.fmtDate(e.date, { day: 'numeric', month: 'long', year: 'numeric' }))} · ${esc(e.note || '')} · ${esc(U.money(e.amount))}</p>
    <div class="catgrid">${catOptions(w, e.type, e.category).map(c => `<button type="button" class="btn${c === e.category ? ' pri' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="row end"><button type="button" class="btn ghost" data-full>${esc(t('Edit everything'))}</button><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button></div>`, (c) => {
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('[data-full]').onclick = () => { U.closeModal(); editEntry(w, id); };
    c.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const cat = b.dataset.c, old = e.category; U.closeModal(); if (cat === old) return;
      Store.update(w.id, d => { const x = d.entries.find(y => y.id === id); if (x) x.category = cat; });
      U.toast(t('Category changed to {c}', { c: cat }), { label: t('Undo'), run: () => Store.update(w.id, d => { const x = d.entries.find(y => y.id === id); if (x) x.category = old; }) });
    });
  });
}
// Edit an entry: type, amount, category, date, note.
function editEntry(w, id) {
  const e = (w.data.entries || []).find(x => x.id === id); if (!e) return;
  const { esc, icon } = U; let type = e.type === 'in' ? 'in' : 'out';
  const opts = (tp, cur) => catOptions(w, tp, cur).map(c => `<option${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
  U.modal(`<h2>${esc(t('Edit entry'))}</h2><form class="stack" id="eef">
    <div class="seg" role="tablist"><button type="button" data-t="out" class="${type === 'out' ? 'on' : ''}">${esc(t('Expense'))}</button><button type="button" data-t="in" class="${type === 'in' ? 'on' : ''}">${esc(t('Income'))}</button></div>
    <div class="fgrid">
      <label class="f">${esc(t('Amount'))} (${esc(Store.settings().currency)})<input class="i" name="amount" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required value="${esc(String(e.amount).replace('.', ','))}"></label>
      <label class="f">${esc(t('Category'))}<select class="i" name="category">${opts(type, e.category)}</select></label>
      <label class="f">${esc(t('Date'))}<input class="i" type="date" name="date" required value="${esc(e.date)}"></label>
    </div>
    <label class="f">${esc(t('Note'))}<input class="i" name="note" maxlength="140" value="${esc(e.note || '')}"></label>
    <div class="row"><button type="button" class="btn ghost danger" data-del>${icon('trash')}${esc(t('Delete'))}</button><span class="sp"></span><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div></form>`, (c) => {
    const f = c.querySelector('#eef');
    c.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      type = b.dataset.t; c.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b));
      const cur = f.category.value; f.category.innerHTML = opts(type, catOptions(w, type).includes(cur) ? cur : '');
    });
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('[data-del]').onclick = () => {
      U.closeModal(); let removed;
      Store.update(w.id, d => { const i = d.entries.findIndex(x => x.id === id); if (i >= 0) removed = d.entries.splice(i, 1)[0]; });
      if (removed) U.toast(t('Entry deleted'), { label: t('Undo'), run: () => Store.update(w.id, d => d.entries.push(removed)) });
    };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const amount = Math.round(parseFloat(String(f.amount.value).replace(',', '.')) * 100) / 100;
      if (!(amount > 0)) return;
      const before = { ...e };
      Store.update(w.id, d => { const x = d.entries.find(y => y.id === id); if (x) Object.assign(x, { type, amount, category: f.category.value, date: f.date.value, note: f.note.value.trim() }); });
      U.closeModal();
      U.toast(t('Saved'), { label: t('Undo'), run: () => Store.update(w.id, d => { const i = d.entries.findIndex(y => y.id === id); if (i >= 0) d.entries[i] = before; }) });
    };
  });
}

// Month picker: a year at a time, with what was spent and earned in each month.
function pickMonth(w, current, done) {
  const { esc, icon } = U;
  const now = Q.monthKey();
  const years = (w.data.entries || []).map(e => Number(String(e.date).slice(0, 4))).filter(Boolean);
  const minY = Math.min(new Date().getFullYear(), ...years), maxY = Math.max(new Date().getFullYear() + 1, ...years);
  let year = Number(current.slice(0, 4));
  const paint = (c) => {
    const cells = Array.from({ length: 12 }, (_, i) => {
      const k = `${year}-${U.pad(i + 1)}`, tot = monthTotals(w, k), has = tot.out || tot.inc;
      return `<button type="button" class="mp-cell${k === current ? ' on' : ''}${k === now ? ' now' : ''}${has ? '' : ' empty'}" data-k="${k}">
        <b>${esc(U.monthName(i))}</b>${has ? `<span class="mp-out">−${esc(U.money(tot.out))}</span>${tot.inc ? `<span class="mp-in">+${esc(U.money(tot.inc))}</span>` : ''}` : `<span class="small muted">—</span>`}</button>`;
    }).join('');
    c.querySelector('#mp-year').textContent = year;
    c.querySelector('[data-y="-1"]').disabled = year <= minY;
    c.querySelector('[data-y="1"]').disabled = year >= maxY;
    c.querySelector('#mp-grid').innerHTML = cells;
    c.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { U.closeModal(); done(b.dataset.k); });
  };
  U.modal(`<h2>${esc(t('Choose a month'))}</h2>
    <div class="row mp-head"><button type="button" class="icon-btn" data-y="-1" aria-label="${esc(t('Previous year'))}">${icon('left')}</button><strong id="mp-year"></strong><button type="button" class="icon-btn" data-y="1" aria-label="${esc(t('Next year'))}">${icon('right')}</button></div>
    <div class="mp-grid" id="mp-grid"></div>
    <div class="row end"><button type="button" class="btn" data-now>${esc(t('This month'))}</button><button type="button" class="btn" data-x>${esc(t('Close'))}</button></div>`, (c) => {
    c.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { year += Number(b.dataset.y); paint(c); });
    c.querySelector('[data-now]').onclick = () => { U.closeModal(); done(now); };
    c.querySelector('[data-x]').onclick = U.closeModal;
    paint(c);
  });
}

function promptText(title, placeholder, value, done, type = 'text') {
  const { esc } = U;
  U.modal(`<h2>${esc(title)}</h2><form class="stack" id="ptf"><input class="i" name="v" type="text" ${type === 'number' ? 'inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?"' : 'maxlength="80"'} required value="${esc(value)}" placeholder="${esc(placeholder)}">
    <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div></form>`, (c) => {
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('#ptf').onsubmit = (e) => { e.preventDefault(); const v = String(new FormData(e.target).get('v')).trim(); if (v) { U.closeModal(); done(v); } };
  });
}
window.promptText = promptText;

// CSV that opens directly in Excel and Google Sheets (also pastes into the Yliop workbook).
async function exportExpenses(w) {
  const rows = [[t('Date'), t('Type'), t('Category'), t('Note'), t('Amount'), t('By')]];
  (w.data.entries || []).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => rows.push([e.date, e.type === 'in' ? t('Income') : t('Expense'), e.category, e.note || '', (e.type === 'in' ? 1 : -1) * e.amount, e.by || '']));
  const p = await window.daybook.saveFile({ name: `${w.title} - ${t('Expenses')}.csv`, data: U.toCsv(rows) });
  if (p) U.toast(t('Saved'));
}
window.exportExpenses = exportExpenses;
