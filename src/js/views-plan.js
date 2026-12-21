// Views: Today, Plans & calendar, Lists, Routines & habits — plus shared UI pieces.
'use strict';
window.V = {};
window.UI = (() => {
  const { esc, icon } = U;

  // Badge telling who else sees an item.
  function shareBadge(it) {
    if (!Store.mine(it)) return `<span class="pill share" title="${esc(t('Shared with you'))}">${icon('share')}${esc(t('From {name}', { name: it.owner_name || t('a friend') }))}${it.can_edit ? '' : ' · ' + esc(t('view only'))}</span>`;
    const n = (it.shares || []).length;
    return n ? `<span class="pill share">${icon('share')}${esc(tn(n, 'person', 'people'))}</span>` : '';
  }
  const shareBtn = (it) => `<button class="icon-btn" data-share="${esc(it.id)}" title="${esc(t('Share'))}" aria-label="${esc(t('Share'))}">${icon('share')}</button>`;
  const delBtn = (it) => `<button class="icon-btn" data-del="${esc(it.id)}" title="${esc(Store.mine(it) ? t('Delete') : t('Remove from my diary'))}" aria-label="${esc(t('Delete'))}">${icon('trash')}</button>`;

  // Checklist rows for an item whose data has `rows: [{id,text,done,group}]`.
  function checks(it, opts = {}) {
    const rows = it.data.rows || [];
    const ro = !Store.canEdit(it);
    let lastGroup = null;
    const lis = rows.map(r => {
      let g = '';
      if (r.group && r.group !== lastGroup) { lastGroup = r.group; g = `<li class="grp-h">${esc(r.group)}</li>`; }
      return g + `<li class="${r.done ? 'done' : ''}" data-row="${esc(r.id)}">
        <input type="checkbox" class="tick" ${r.done ? 'checked' : ''} ${ro ? 'disabled' : ''} aria-label="${esc(r.text)}">
        <span class="t" ${ro ? '' : 'data-edit'}>${esc(r.text)}</span>${r.qty ? `<span class="pill">${esc(r.qty)}</span>` : ''}
        ${ro ? '' : `<button class="icon-btn x" data-rm aria-label="${esc(t('Remove'))}">${icon('trash')}</button>`}</li>`;
    }).join('');
    return `<ul class="checks" data-list="${esc(it.id)}">${lis || `<li class="muted small">${esc(opts.empty || t('Nothing here yet.'))}</li>`}</ul>
      ${ro ? '' : `<form class="add-row" data-add="${esc(it.id)}"><input class="i" placeholder="${esc(opts.placeholder || t('Add an item'))}" aria-label="${esc(t('Add an item'))}"><button class="btn" type="submit">${icon('plus')}</button></form>`}`;
  }
  // One delegated binder for every checklist inside `root`.
  function bindChecks(root) {
    root.querySelectorAll('ul.checks[data-list]').forEach(ul => {
      const id = ul.dataset.list;
      ul.addEventListener('change', (e) => {
        if (!e.target.classList.contains('tick')) return;
        const rid = e.target.closest('li').dataset.row;
        Store.update(id, d => { const r = d.rows.find(x => x.id === rid); if (r) r.done = e.target.checked; });
      });
      ul.addEventListener('click', (e) => {
        const li = e.target.closest('li[data-row]'); if (!li) return;
        if (e.target.closest('[data-rm]')) {
          let removed, idx;
          Store.update(id, d => { idx = d.rows.findIndex(x => x.id === li.dataset.row); removed = d.rows.splice(idx, 1)[0]; });
          U.toast(t('Item removed'), { label: t('Undo'), run: () => Store.update(id, d => d.rows.splice(idx, 0, removed)) });
        } else if (e.target.matches('[data-edit]') && e.target.contentEditable !== 'true') {
          const sp = e.target; sp.contentEditable = 'true'; sp.focus();
          document.getSelection().selectAllChildren(sp);
          const done = (save) => { sp.contentEditable = 'false'; const v = sp.textContent.trim(); if (save && v) Store.update(id, d => { const r = d.rows.find(x => x.id === li.dataset.row); if (r) r.text = v; }); else Store.update(id, () => {}, { silent: false }); };
          sp.onkeydown = (k) => { if (k.key === 'Enter') { k.preventDefault(); done(true); } if (k.key === 'Escape') done(false); };
          sp.onblur = () => done(true);
        }
      });
    });
    root.querySelectorAll('form[data-add]').forEach(f => f.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = f.querySelector('input'); const v = inp.value.trim(); if (!v) return;
      Store.update(f.dataset.add, d => { (d.rows = d.rows || []).push({ id: U.uid(), text: v, done: false }); });
      setTimeout(() => { const again = document.querySelector(`form[data-add="${f.dataset.add}"] input`); if (again) again.focus(); }, 40);
    }));
  }
  const swatches = (sel, name = 'color') => `<div class="row">${D.COLORS.map(c => `<label><input type="radio" name="${name}" value="${c}" ${c === sel ? 'checked' : ''} hidden><span class="swatch ${c === sel ? 'on' : ''}" style="background:${c}"></span></label>`).join('')}</div>`;
  function bindSwatches(root) { root.querySelectorAll('input[name=color]').forEach(r => r.addEventListener('change', () => { root.querySelectorAll('.swatch').forEach(s => s.classList.remove('on')); r.nextElementSibling.classList.add('on'); })); }
  const on = (id) => Store.settings().sections[id] !== false;
  return { shareBadge, shareBtn, delBtn, checks, bindChecks, swatches, bindSwatches, on };
})();

// ---------- shared queries ----------
window.Q = {
  plansOn: (day) => Store.all('plan').filter(p => p.data.date === day).sort((a, b) => (a.data.time || '99').localeCompare(b.data.time || '99')),
  menuFor: (ws) => Store.all('menu').find(m => m.data.weekStart === ws),
  wallets: () => Store.all('wallet').sort((a, b) => (a.data.order || 0) - (b.data.order || 0)),
  monthKey: (d = new Date()) => U.iso(d).slice(0, 7)
};

// ---------- attachments ----------
// A file is either a copy on this computer (local), a Google Drive link (url), or both.
window.Files = {
  async open(f) {
    if (!f) return;
    if (f.local && await window.daybook.files.open(f.local)) return;
    if (f.url) { window.daybook.openExternal(f.url); return; }
    U.toast(t(f.local ? 'This file is only on the computer where it was added.' : 'Could not open the file.'));
  },
  chips(files, attr) {
    const { esc } = U;
    return (files || []).map((f, i) => `<button type="button" class="chip file" ${attr}="${i}" title="${esc(t('Open {n}', { n: f.name }))}">${U.icon('clip')}<span>${esc(f.name)}</span></button>`).join('');
  },
  // Deletes our copy only when no other plan still uses it (repeating plans share files).
  forget(f, exceptId) {
    if (!f || !f.local) return;
    const used = Store.all('plan').some(p => p.id !== exceptId && (p.data.files || []).some(x => x.local === f.local));
    if (!used) window.daybook.files.remove(f.local);
  }
};

// ---------- plan editor ----------
// With more than one Google account connected: which account a plan goes to. A plan already in
// Google Calendar stays in its account (shown, not changeable).
function gacctField(p) {
  const esc = U.esc, list = window.GCal ? GCal.emails() : [];
  if (list.length < 2) return '';
  if (p.gcal) { const a = GCal.linkAcct(p.gcal); return `<p class="small muted">${esc(t('In Google Calendar of {e}', { e: a }))}</p>`; }
  const cur = GCal.targetOf({ data: p });
  return `<label class="f">${esc(t('Google account'))}<select class="i" name="gacct">${list.map(e => `<option value="${esc(e)}" ${e === cur ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>`;
}
window.editPlan = function editPlan(plan, presetDate) {
  const esc = U.esc;
  const p = plan ? plan.data : { date: presetDate || U.iso(), time: '', end: '', color: D.COLORS[0], note: '' };
  const title = plan ? plan.title : '';
  U.modal(`<h2>${esc(plan ? t('Edit plan') : t('New plan'))}</h2>
    <form class="stack" id="pf">
      <label class="f">${esc(t('What'))}<input class="i" name="title" required maxlength="200" value="${esc(title)}" placeholder="${esc(t('e.g. Dentist, Football practice, Dinner with Ana'))}"></label>
      <div class="fgrid">
        <label class="f">${esc(t('Date'))}<input class="i" type="date" name="date" required value="${esc(p.date)}"></label>
        <label class="f">${esc(t('From'))}<input class="i" type="time" name="time" value="${esc(p.time)}"></label>
        <label class="f">${esc(t('To'))}<input class="i" type="time" name="end" value="${esc(p.end)}"></label>
      </div>
      ${window.Reminders ? Reminders.planField(p.remind) : ''}
      ${plan ? '' : `<label class="f">${esc(t('Repeat'))}<select class="i" name="repeat"><option value="0">${esc(t('Does not repeat'))}</option><option value="w4">${esc(t('Every week, 4 times'))}</option><option value="w12">${esc(t('Every week, 12 times'))}</option><option value="m6">${esc(t('Every month, 6 times'))}</option><option value="m12">${esc(t('Every month, 12 times'))}</option></select></label>`}
      <label class="f">${esc(t('Colour'))}${UI.swatches(p.color)}</label>
      ${gacctField(p)}
      <label class="f">${esc(t('Notes'))}<textarea class="i" name="note" maxlength="4000">${esc(p.note)}</textarea></label>
      <div class="f"><span>${esc(t('Attachments'))}</span><div class="chips" id="pf-files"></div>
        <div class="row"><button type="button" class="btn" data-add-file>${U.icon('clip')}${esc(t('Add file'))}</button></div>
        ${GCal.status().connected ? `<p class="small muted">${esc(t('Files from Google Calendar open in your web browser. Files you add here also go to Google Calendar.'))}</p>` : ''}</div>
      <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div>
    </form>`, (c) => {
    UI.bindSwatches(c);
    const files = (p.files || []).map(x => Object.assign({}, x)), added = [], dropped = [];
    let saved = false;
    const drawFiles = () => {
      const box = c.querySelector('#pf-files');
      box.innerHTML = files.map((x, i) => `<span class="chip file-edit"><button type="button" class="flink" data-open="${i}">${U.icon('clip')}<span>${esc(x.name)}</span></button><button type="button" data-rm="${i}" aria-label="${esc(t('Remove'))}">×</button></span>`).join('');
      box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => Files.open(files[+b.dataset.open]));
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const [x] = files.splice(+b.dataset.rm, 1); if (x) dropped.push(x); drawFiles(); });
    };
    drawFiles();
    c.querySelector('[data-add-file]').onclick = async () => {
      const r = await window.daybook.files.pick();
      if (!r) return;
      r.files.forEach(x => { files.push(x); added.push(x); });
      if (r.skipped && r.skipped.length) U.toast(t('Not added (too big or not allowed): {n}', { n: r.skipped.join(', ') }));
      drawFiles();
    };
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('#pf').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const data = { date: f.get('date'), time: f.get('time') || '', end: f.get('end') || '', color: f.get('color') || D.COLORS[0], note: f.get('note') || '' };
      const ga = f.get('gacct'); if (ga !== null) data.gacct = ga; else if (p.gacct) data.gacct = p.gacct;
      if (p.gcal) data.gcal = p.gcal;
      const rm = f.get('remind'); if (rm !== null && rm !== '') data.remind = Number(rm); else if (plan) data.remind = '';
      if (files.length || (p.files && p.files.length)) data.files = files;
      saved = true;
      added.filter(x => !files.includes(x)).forEach(x => window.daybook.files.remove(x.local));
      dropped.filter(x => !added.includes(x)).forEach(x => Files.forget(x, plan && plan.id));
      if (plan) Store.update(plan.id, { title: f.get('title'), data });
      else {
        const rep = f.get('repeat') || '0'; const n = rep === '0' ? 1 : Number(rep.slice(1));
        for (let k = 0; k < n; k++) {
          const d = U.parse(data.date);
          if (rep[0] === 'w') d.setDate(d.getDate() + 7 * k); else if (rep[0] === 'm') d.setMonth(d.getMonth() + k);
          Store.create('plan', f.get('title'), Object.assign({}, data, { date: U.iso(d), done: false }));
        }
      }
      U.closeModal();
    };
    // Closing without saving (Cancel, Esc, click outside): throw away the copies of files added in this window.
    return () => { if (!saved) added.forEach(x => window.daybook.files.remove(x.local)); };
  });
};
// "18:30 Dentist" → time + title
window.quickPlan = function quickPlan(text, day) {
  const m = text.match(/^\s*(\d{1,2})[:h.](\d{2})\s+(.+)$/i) || text.match(/^\s*(\d{1,2})h\s+(.+)$/i);
  let time = '', title = text.trim();
  if (m && m.length === 4) { time = U.pad(m[1]) + ':' + m[2]; title = m[3]; }
  else if (m && m.length === 3) { time = U.pad(m[1]) + ':00'; title = m[2]; }
  return Store.create('plan', title, { date: day, time, end: '', color: D.COLORS[0], note: '', done: false });
};

function timeline(plans) {
  const { esc } = U;
  if (!plans.length) return `<div class="empty"><b>${esc(t('A free day'))}</b>${esc(t('Nothing planned yet.'))}</div>`;
  return `<ul class="timeline">${plans.map(p => `<li class="${p.data.done ? 'done' : ''}" style="--c:${esc(p.data.color)}">
    <span class="tm">${esc(p.data.time || '—')}</span><span class="bar"></span>
    <span class="ti">${esc(p.title)}${p.data.end ? ` <small>${esc(t('until {t}', { t: p.data.end }))}</small>` : ''}${p.data.note ? `<small>${esc(p.data.note.slice(0, 140))}</small>` : ''} ${UI.shareBadge(p)}${(p.data.files || []).length ? `<span class="chips tl-files">${Files.chips(p.data.files, `data-file-of="${esc(p.id)}" data-file`)}</span>` : ''}</span>
    <span class="row"><input type="checkbox" class="tick" data-done="${esc(p.id)}" ${p.data.done ? 'checked' : ''} aria-label="${esc(t('Done'))}"><button class="icon-btn" data-edit-plan="${esc(p.id)}" aria-label="${esc(t('Edit'))}">${U.icon('edit')}</button>${Store.mine(p) ? UI.shareBtn(p) : ''}${UI.delBtn(p)}</span></li>`).join('')}</ul>`;
}
function bindTimeline(el) {
  el.querySelectorAll('[data-done]').forEach(c => c.onchange = () => Store.update(c.dataset.done, d => { d.done = c.checked; }));
  el.querySelectorAll('[data-edit-plan]').forEach(b => b.onclick = () => editPlan(Store.get(b.dataset.editPlan)));
  el.querySelectorAll('[data-file-of]').forEach(b => b.onclick = () => { const p = Store.get(b.dataset.fileOf); if (p) Files.open((p.data.files || [])[+b.dataset.file]); });
}

// ---------- TODAY (dashboard) ----------
const QUOTES = ['An organized life is a freer life.', 'Small steps every day add up to big changes.', 'Do today what your future self will thank you for.', 'One thing at a time, and that thing well.', 'A plan is a dream with a date.', 'Rest is part of the plan too.'];
function specialList(flag, title) {
  let l = Store.all('list').find(x => x.data[flag]);
  if (!l) l = Store.create('list', title, { type: 'todo', [flag]: true, rows: [] });
  return l;
}
V.today = {
  // "Bom dia / Boa tarde / Boa noite, Alfredo!" with a small sun or moon that matches the hour.
  title: () => { const n = Store.settings().name, h = new Date().getHours(); const g = h >= 5 && h < 12 ? t('Good morning') : h >= 12 && h < 20 ? t('Good afternoon') : t('Good evening'); return n ? `${g}, ${n}!` : `${g}!`; },
  titleIcon: () => {
    const h = new Date().getHours();
    if (h >= 5 && h < 20) {
      const rays = Array.from({ length: 8 }, (_, i) => `<line x1="32" y1="6" x2="32" y2="13" transform="rotate(${i * 45} 32 32)"/>`).join('');
      return `<svg class="hi-ic hi-sun${h >= 17 ? ' late' : ''}" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="hi-sun-g" cx="40%" cy="35%"><stop offset="0" stop-color="#fff6c8"/><stop offset=".55" stop-color="#ffc94d"/><stop offset="1" stop-color="#ff9a3c"/></radialGradient></defs><g class="rays">${rays}</g><circle cx="32" cy="32" r="13" fill="url(#hi-sun-g)" stroke="none"/></svg>`;
    }
    return `<svg class="hi-ic hi-moon" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="hi-moon-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9ecff"/><stop offset="1" stop-color="#9aa8ff"/></linearGradient></defs><path d="M40 10a22 22 0 1 0 14 34A18 18 0 0 1 40 10z" fill="url(#hi-moon-g)" stroke="none"/><g class="stars" stroke="none" fill="#ffe27a"><circle cx="14" cy="14" r="2.2"/><circle cx="24" cy="6" r="1.4"/><circle cx="8" cy="28" r="1.6"/></g></svg>`;
  },
  sub: () => t('Organize your life. One step closer to your dreams.'),
  top: () => {
    const q = QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length];
    return `<div class="quote-card">${U.icon('heart')}<span>“${U.esc(t(q))}”</span></div>`;
  },
  render(el) {
    const { esc, icon } = U;
    const day = U.iso(), now = new Date(), nowHM = U.pad(now.getHours()) + ':' + U.pad(now.getMinutes());
    const s = Store.settings();
    const tiles = [
      ['plans', 'calendar', t('My calendar'), t('See your events'), 'blue'],
      ['routines', 'target', t('My habits'), t('Track your progress'), 'pink'],
      ['money', 'chart', t('Finances'), t('Keep spending under control'), 'green'],
      ['notes', 'note', t('My notes'), t('Ideas and more'), 'orange']
    ].filter(x => UI.on(x[0]));
    // tasks: the "Today's tasks" list (created on first use)
    const tasksList = Store.all('list').find(x => x.data.today);
    const tasks = tasksList ? (tasksList.data.rows || []) : [];
    // upcoming: from now on, next 6 plans
    const upcoming = Store.all('plan').filter(p => !p.data.done && (p.data.date > day || (p.data.date === day && (!p.data.time || p.data.time >= nowHM))))
      .sort((a, b) => (a.data.date + (a.data.time || '00:00')).localeCompare(b.data.date + (b.data.time || '00:00'))).slice(0, 6);
    const habits = Store.all('habit');
    const ws = U.weekStart();
    const quick = Store.all('list').find(x => x.data.quick);
    const quickRows = quick ? (quick.data.rows || []) : [];
    const TASK_ICONS = ['check', 'star', 'heart', 'cart', 'bulb', 'home'];
    const taskRow = (r, i, listId, ro) => `<li class="${r.done ? 'done' : ''}" data-row="${esc(r.id)}"><input type="checkbox" class="tick" ${r.done ? 'checked' : ''} ${ro ? 'disabled' : ''} aria-label="${esc(r.text)}"><span class="t" ${ro ? '' : 'data-edit'}>${esc(r.text)}</span><span class="row-ic" style="--c:${D.COLORS[i % D.COLORS.length]}">${icon(TASK_ICONS[i % TASK_ICONS.length])}</span>${ro ? '' : `<button class="icon-btn x" data-rm aria-label="${esc(t('Remove'))}" data-tip="${esc(t('Remove'))}">${icon('trash')}</button>`}</li>`;
    const whenLabel = (p) => p.data.date === day ? (p.data.time || t('Today')) : U.fmtDate(p.data.date, { weekday: 'short', day: 'numeric' }) + (p.data.time ? ' · ' + p.data.time : '');

    el.innerHTML = `
      ${window.News ? News.card() : ''}
      ${Bills.todayCard()}
      ${tiles.length ? `<div class="tiles">${tiles.map(([id, ic, a, b, c]) => `<a class="tile tile-${c}" href="#${id}"><span class="tile-ic">${icon(ic)}</span><span class="tile-tx"><b>${esc(a)}</b><small>${esc(b)}</small></span>${icon('right')}</a>`).join('')}</div>` : ''}
      <div class="dash3">
        <div class="card dash"><h3>${esc(t("Today's tasks"))}<span class="sp"></span>${tasksList ? `<a class="more-link" href="#lists">${esc(t('See all'))} →</a>` : ''}</h3>
          <ul class="checks"${tasksList ? ` data-list="${esc(tasksList.id)}"` : ''}>${tasks.length ? tasks.map((r, i) => taskRow(r, i, tasksList.id, !Store.canEdit(tasksList))).join('') : `<li class="muted">${esc(t('Nothing yet — add your first task below.'))}</li>`}</ul>
          <form class="add-row" id="task-add"><input class="i" placeholder="${esc(t('Add a task'))}" aria-label="${esc(t('Add a task'))}"><button class="btn" data-tip="${esc(t('Add'))}">${icon('plus')}</button></form></div>
        <div class="card dash"><h3>${esc(t('Upcoming events'))}<span class="sp"></span><a class="more-link" href="#plans">${esc(t('See calendar'))} →</a></h3>
          ${upcoming.length ? `<ul class="events">${upcoming.map(p => `<li><span class="dot" style="background:${esc(p.data.color || '#2f6fed')}"></span>${window.Mail && Mail.fromEmail(p) ? `<button type="button" class="ev-t ev-mail" data-ev-mail="${esc(p.id)}" title="${esc(t('See the email'))}">${esc(p.title)} ${icon('mail')}</button>` : `<span class="ev-t">${esc(p.title)}</span>`}${(p.data.files || []).length ? `<button class="icon-btn ev-clip" data-files-of="${esc(p.id)}" title="${esc(t('Attachments'))}: ${esc(p.data.files.map(f => f.name).join(', '))}" aria-label="${esc(t('Attachments'))}">${U.icon('clip')}<small>${p.data.files.length}</small></button>` : ''}<span class="ev-w">${esc(whenLabel(p))}</span></li>`).join('')}</ul>` : `<p class="muted">${esc(t('Nothing planned yet.'))}</p>`}
          <form class="add-row" id="quick"><input class="i" placeholder="${esc(t('Quick add: 18:30 Dentist'))}" aria-label="${esc(t('Quick add'))}"><button class="btn" data-tip="${esc(t('Add'))}">${icon('plus')}</button></form></div>
        <div class="card dash"><h3>${esc(t('Habits this week'))}<span class="sp"></span><a class="more-link" href="#routines">${esc(t('All'))} →</a></h3>
          ${habits.length ? `<div class="hgrid" style="--n:${habits.length}"><span></span>${U.dow().map(d => `<span class="hd">${esc(d.slice(0, 1))}</span>`).join('')}
            ${habits.map(h => `<span class="hn">${esc(h.title)}</span>${[0, 1, 2, 3, 4, 5, 6].map(i => { const di = U.iso(U.addDays(ws, i)); const on = (h.data.log || {})[di]; return `<button class="hdot ${on ? 'on' : ''} ${di === day ? 'td' : ''}" style="--c:${esc(h.data.color || '#0f9d8a')}" data-hd="${esc(h.id)}" data-day="${di}" data-tip="${esc(h.title + ' · ' + U.fmtDate(di))}" aria-label="${esc(h.title + ' ' + U.fmtDate(di))}"></button>`; }).join('')}`).join('')}</div>`
          : `<p class="muted">${esc(t('Drink water, read 10 pages, walk 30 minutes… pick one small thing.'))}</p><a class="btn" href="#routines">${icon('plus')}${esc(t('Habit'))}</a>`}</div>
      </div>
      ${window.Mail ? Mail.card() : ''}
      <div class="dash3 bottom">
        <div class="motto">${leafArt()}<p>${esc(t('Discipline today, results tomorrow.'))}</p></div>
        <div class="card dash"><h3>${esc(t('Quick notes'))}</h3>
          <ul class="checks"${quick ? ` data-list="${esc(quick.id)}"` : ''}>${quickRows.length ? quickRows.map((r, i) => taskRow(r, i, quick.id, !Store.canEdit(quick)).replace(/<span class="row-ic"[^]*?<\/span>/, '')).join('') : `<li class="muted">${esc(t('Jot something down…'))}</li>`}</ul>
          <form class="add-row" id="note-add"><input class="i" placeholder="${esc(t('Write a quick note'))}"><button class="btn" data-tip="${esc(t('Add'))}">${icon('plus')}</button></form></div>
        <div class="sticky"><span class="tape"></span><div class="sticky-t" contenteditable="true" spellcheck="false" id="sticky" aria-label="${esc(t('Sticky note'))}">${esc(s.sticky != null ? s.sticky : t('Small habits, big changes'))}</div>${icon('heart')}</div>
      </div>`;

    UI.bindChecks(el);
    Bills.bind(el, null);
    if (window.Mail) Mail.bind(el);
    if (window.News) News.bind(el);
    el.querySelectorAll('[data-ev-mail]').forEach(b => b.onclick = () => { const p = Store.get(b.dataset.evMail); if (p) Mail.showForPlan(p); });
    el.querySelector('#task-add').onsubmit = (e) => {
      e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (!v) return;
      const l = specialList('today', t("Today's tasks"));
      Store.update(l.id, d => { (d.rows = d.rows || []).push({ id: U.uid(), text: v, done: false }); });
      setTimeout(() => { const i = document.querySelector('#task-add input'); if (i) i.focus(); }, 40);
    };
    // One file opens straight away; with more, the plan opens so the person can pick.
    el.querySelectorAll('[data-files-of]').forEach(b => b.onclick = () => { const p = Store.get(b.dataset.filesOf); if (!p) return; const fs = p.data.files || []; if (fs.length === 1) Files.open(fs[0]); else editPlan(p); });
    el.querySelector('#note-add').onsubmit = (e) => {
      e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (!v) return;
      const l = specialList('quick', t('Quick notes'));
      Store.update(l.id, d => { (d.rows = d.rows || []).push({ id: U.uid(), text: v, done: false }); });
      setTimeout(() => { const i = document.querySelector('#note-add input'); if (i) i.focus(); }, 40);
    };
    el.querySelector('#quick').onsubmit = (e) => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (v) { quickPlan(v, day); U.toast(t('Added to your calendar')); } };
    el.querySelectorAll('[data-hd]').forEach(b => b.onclick = () => Store.update(b.dataset.hd, d => { d.log = d.log || {}; if (d.log[b.dataset.day]) delete d.log[b.dataset.day]; else d.log[b.dataset.day] = true; }));
    const st = el.querySelector('#sticky');
    st.onblur = () => Store.setSettings({ sticky: st.textContent.trim() });
    st.onkeydown = (k) => { if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); st.blur(); } };
  }
};
function leafArt() {
  return `<svg viewBox="0 0 120 120" class="leaf" aria-hidden="true"><path d="M60 112V58" stroke="#2e9e5b" stroke-width="4" stroke-linecap="round"/><path d="M60 70C34 70 22 52 24 30c22 0 38 14 36 40z" fill="#4cb782"/><path d="M60 58c0-26 14-42 38-44 2 26-14 44-38 44z" fill="#2e9e5b"/><path d="M60 92c-14 0-24-8-26-20 14-2 26 6 26 20z" fill="#7fd0a6"/></svg>`;
}
function streak(h) { let n = 0; const log = h.data.log || {}; let d = new Date(); if (!log[U.iso(d)]) d = U.addDays(d, -1); while (log[U.iso(d)]) { n++; d = U.addDays(d, -1); } return n; }
function routineChecks(r, day) {
  const done = new Set(((r.data.log || {})[day]) || []);
  return `<ul class="checks">${(r.data.steps || []).map(s => `<li class="${done.has(s.id) ? 'done' : ''}"><input type="checkbox" class="tick" data-rt="${U.esc(r.id)}" data-step="${U.esc(s.id)}" data-day="${day}" ${done.has(s.id) ? 'checked' : ''}><span class="t">${U.esc(s.text)}</span></li>`).join('')}</ul>`;
}
function bindRoutine(el) {
  el.querySelectorAll('[data-rt]').forEach(c => c.onchange = () => Store.update(c.dataset.rt, d => {
    d.log = d.log || {}; const arr = new Set(d.log[c.dataset.day] || []);
    if (c.checked) arr.add(c.dataset.step); else arr.delete(c.dataset.step);
    d.log[c.dataset.day] = [...arr];
    for (const k of Object.keys(d.log)) if (k < U.iso(U.addDays(new Date(), -60))) delete d.log[k];
  }));
}

// ---------- PLANS & CALENDAR ----------
let calMonth = null, calSel = null;
V.plans = {
  title: () => t('Plans & calendar'),
  sub: () => t('Click a day to see or add plans'),
  render(el) {
    const { esc } = U;
    if (!calMonth) { const n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); calSel = U.iso(); }
    const first = U.weekStart(calMonth);
    const today = U.iso();
    const all = Store.all('plan');
    const byDay = {}; all.forEach(p => (byDay[p.data.date] = byDay[p.data.date] || []).push(p));
    Object.values(byDay).forEach(a => a.sort((x, y) => (x.data.time || '99').localeCompare(y.data.time || '99')));
    let cells = '';
    const lastDay = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0);
    const cellsN = Math.ceil((Math.round((lastDay - first) / 864e5) + 1) / 7) * 7;
    for (let k = 0; k < cellsN; k++) {
      const d = U.addDays(first, k), di = U.iso(d), ps = byDay[di] || [];
      cells += `<button class="d ${d.getMonth() !== calMonth.getMonth() ? 'out' : ''} ${di === today ? 'today' : ''} ${di === calSel ? 'sel' : ''}" data-day="${di}">
        <span class="n">${d.getDate()}</span>${ps.slice(0, 3).map(p => `<span class="ev" style="--c:${esc(p.data.color)}">${esc((p.data.time ? p.data.time + ' ' : '') + p.title)}</span>`).join('')}${ps.length > 3 ? `<span class="more">+${ps.length - 3}</span>` : ''}</button>`;
    }
    const selPlans = byDay[calSel] || [];
    el.innerHTML = `
      <div class="toolbar">
        <button class="icon-btn" data-m="-1" aria-label="${esc(t('Previous month'))}">${U.icon('left')}</button>
        <strong style="font-size:20px;min-width:180px">${esc(U.monthName(calMonth.getMonth()))} ${calMonth.getFullYear()}</strong>
        <button class="icon-btn" data-m="1" aria-label="${esc(t('Next month'))}">${U.icon('right')}</button>
        <button class="btn" data-today>${esc(t('Today'))}</button><span class="sp"></span>
        <button class="btn pri" data-new>${U.icon('plus')}${esc(t('New plan'))}</button>
      </div>
      <div class="cols">
        <div class="cal">${U.dow().map(d => `<div class="dow">${esc(d)}</div>`).join('')}${cells}</div>
        <div class="card tape" style="--c:var(--sky)"><h2>${esc(U.cap(U.fmtDate(calSel, { weekday: 'long', day: 'numeric', month: 'long' })))}</h2>
          ${timeline(selPlans)}
          <form class="add-row" id="quick"><input class="i" placeholder="${esc(t('Quick add: 18:30 Dentist'))}"><button class="btn">${U.icon('plus')}</button></form></div>
      </div>`;
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(b.dataset.m), 1); V.plans.render(el); });
    el.querySelector('[data-today]').onclick = () => { calMonth = null; V.plans.render(el); };
    el.querySelector('[data-new]').onclick = () => editPlan(null, calSel);
    el.querySelectorAll('.cal [data-day]').forEach(b => { b.onclick = () => { calSel = b.dataset.day; V.plans.render(el); }; b.ondblclick = () => editPlan(null, b.dataset.day); });
    el.querySelector('#quick').onsubmit = (e) => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (v) quickPlan(v, calSel); };
    bindTimeline(el);
  }
};

// ---------- LISTS ----------
V.lists = {
  title: () => t('Lists'),
  sub: () => t('To-dos and shopping lists — share one and tick it off together'),
  render(el) {
    const { esc } = U;
    const lists = Store.all('list').filter(l => l.data.type !== 'checklist').sort((a, b) => (b.local_ts || 0) - (a.local_ts || 0));
    el.innerHTML = `<div class="toolbar"><button class="btn pri" data-new="todo">${U.icon('plus')}${esc(t('To-do list'))}</button><button class="btn" data-new="shopping">${U.icon('cart')}${esc(t('Shopping list'))}</button></div>
      ${lists.length ? `<div class="grid">${lists.map(l => listCard(l)).join('')}</div>` : `<div class="empty"><b>${esc(t('No lists yet'))}</b>${esc(t('Start a to-do or a shopping list.'))}</div>`}`;
    el.querySelectorAll('[data-new]').forEach(b => b.onclick = () => {
      const type = b.dataset.new;
      Store.create('list', type === 'shopping' ? t('Shopping') : t('To do'), { type, rows: [] });
    });
    bindListCards(el);
  }
};
function listCard(l) {
  const { esc } = U;
  const rows = l.data.rows || [];
  const left = rows.filter(r => !r.done).length;
  return `<div class="card tape" style="--c:${l.data.type === 'shopping' ? 'var(--leaf)' : l.data.type === 'checklist' ? 'var(--sky)' : 'var(--sun)'}">
    <h3><span class="t" ${Store.canEdit(l) ? `data-rename="${esc(l.id)}" title="${esc(t('Click to rename'))}"` : ''}>${esc(l.title)}</span><span class="sp"></span>${UI.shareBadge(l)}</h3>
    <p class="small muted" style="margin:-6px 0 6px">${esc(rows.length ? t('{left} of {n} left', { left, n: rows.length }) : t('Empty'))}</p>
    ${UI.checks(l)}
    <div class="row end" style="margin-top:8px">
      ${rows.some(r => r.done) && Store.canEdit(l) ? `<button class="btn ghost" data-clear="${esc(l.id)}">${esc(t('Clear ticked'))}</button>` : ''}
      ${l.data.type === 'shopping' || l.data.type === 'checklist' ? `<a class="icon-btn" href="#print" data-print-list="${esc(l.id)}" title="${esc(t('Print'))}">${U.icon('print')}</a>` : ''}
      ${Store.mine(l) ? UI.shareBtn(l) : ''}${UI.delBtn(l)}
    </div></div>`;
}
function bindListCards(el) {
  UI.bindChecks(el);
  el.querySelectorAll('[data-clear]').forEach(b => b.onclick = () => Store.update(b.dataset.clear, d => { d.rows = d.rows.filter(r => !r.done); }));
  el.querySelectorAll('[data-print-list]').forEach(a => a.onclick = () => { window.printPreset = { kind: a.closest('.card').querySelector('.checks') && 'list', id: a.dataset.printList }; });
  el.querySelectorAll('[data-rename]').forEach(s => s.onclick = () => {
    s.contentEditable = 'true'; s.focus(); document.getSelection().selectAllChildren(s);
    const fin = () => { s.contentEditable = 'false'; const v = s.textContent.trim(); if (v) Store.update(s.dataset.rename, { title: v }); };
    s.onblur = fin; s.onkeydown = (k) => { if (k.key === 'Enter') { k.preventDefault(); s.blur(); } };
  });
}

// ---------- ROUTINES & HABITS ----------
V.routines = {
  title: () => t('Routines & habits'),
  sub: () => t('Tick off the steps that repeat, keep your streaks going'),
  render(el) {
    const { esc } = U;
    const routines = Store.all('routine');
    const habits = Store.all('habit');
    const ws = U.weekStart(), today = U.iso();
    el.innerHTML = `<div class="cols">
      <div class="stack">
        <div class="toolbar" style="margin:0"><h2 style="margin:0;font-size:19px">${esc(t('Routines'))}</h2><span class="sp"></span><button class="btn" data-new-r>${U.icon('plus')}${esc(t('Routine'))}</button></div>
        ${routines.length ? routines.map(r => `<div class="card tape" style="--c:var(--teal)"><h3>${esc(r.title)}<span class="sp"></span>${UI.shareBadge(r)}${Store.canEdit(r) ? `<button class="icon-btn" data-edit-r="${esc(r.id)}" aria-label="${esc(t('Edit'))}">${U.icon('edit')}</button>` : ''}${Store.mine(r) ? UI.shareBtn(r) : ''}${UI.delBtn(r)}</h3>
          <p class="small muted" style="margin:-6px 0 4px">${esc(t('Today'))}</p>${routineChecks(r, today)}</div>`).join('')
        : `<div class="empty"><b>${esc(t('No routines yet'))}</b><p>${esc(t('Start with a ready-made one and change it to suit you.'))}</p><div class="row" style="justify-content:center"><button class="btn" data-sample="morning">${esc(t('Morning routine'))}</button><button class="btn" data-sample="evening">${esc(t('Evening routine'))}</button></div></div>`}
      </div>
      <div class="stack">
        <div class="toolbar" style="margin:0"><h2 style="margin:0;font-size:19px">${esc(t('Habits this week'))}</h2><span class="sp"></span><button class="btn" data-new-h>${U.icon('plus')}${esc(t('Habit'))}</button></div>
        <div class="card">${habits.length ? habits.map(h => `<div class="habit" style="--c:${esc(h.data.color || D.COLORS[3])}">
          <div><b>${esc(h.title)}</b> ${UI.shareBadge(h)}<div class="small muted">${esc(t('Streak'))}: ${esc(tn(streak(h), 'day', 'days'))}${h.data.goal ? ' · ' + esc(t('goal {n}/week', { n: h.data.goal })) : ''}</div></div>
          <div class="row"><div class="week-dots">${[0, 1, 2, 3, 4, 5, 6].map(i => { const di = U.iso(U.addDays(ws, i)); return `<button class="${(h.data.log || {})[di] ? 'on' : ''} ${di === today ? 'td' : ''}" data-hd="${esc(h.id)}" data-day="${di}" title="${esc(U.fmtDate(di))}">${esc(U.dow()[i].slice(0, 2))}</button>`; }).join('')}</div>
          ${Store.mine(h) ? UI.shareBtn(h) : ''}${UI.delBtn(h)}</div></div>`).join('') : `<p class="muted">${esc(t('Drink water, read 10 pages, walk 30 minutes… pick one small thing.'))}</p>`}</div>
      </div></div>`;
    bindRoutine(el);
    el.querySelectorAll('[data-hd]').forEach(b => b.onclick = () => Store.update(b.dataset.hd, d => { d.log = d.log || {}; if (d.log[b.dataset.day]) delete d.log[b.dataset.day]; else d.log[b.dataset.day] = true; }));
    el.querySelectorAll('[data-sample]').forEach(b => b.onclick = () => {
      const m = b.dataset.sample === 'morning';
      const steps = (m ? ['Make the bed', 'Glass of water', 'Shower and get dressed', 'Breakfast', 'Check today\'s plans', 'Pack bag and keys'] : ['Tidy the kitchen', 'Prepare tomorrow\'s clothes', 'Check tomorrow\'s plans', 'Screens off', 'Read for 10 minutes', 'Lights out']).map(s => ({ id: U.uid(), text: t(s) }));
      Store.create('routine', m ? t('Morning routine') : t('Evening routine'), { when: b.dataset.sample, steps, log: {} });
    });
    const nr = el.querySelector('[data-new-r]'); if (nr) nr.onclick = () => editRoutine(null);
    el.querySelectorAll('[data-edit-r]').forEach(b => b.onclick = () => editRoutine(Store.get(b.dataset.editR)));
    el.querySelector('[data-new-h]').onclick = () => {
      U.modal(`<h2>${U.esc(t('New habit'))}</h2><form class="stack" id="hf"><label class="f">${U.esc(t('Habit'))}<input class="i" name="title" required maxlength="80" placeholder="${U.esc(t('e.g. Walk 30 minutes'))}"></label>
        <label class="f">${U.esc(t('Times per week (goal)'))}<input class="i" type="number" name="goal" min="1" max="7" value="7"></label>
        <label class="f">${U.esc(t('Colour'))}${UI.swatches(D.COLORS[3])}</label>
        <div class="row end"><button type="button" class="btn" data-x>${U.esc(t('Cancel'))}</button><button class="btn pri">${U.esc(t('Save'))}</button></div></form>`, (c) => {
        UI.bindSwatches(c); c.querySelector('[data-x]').onclick = U.closeModal;
        c.querySelector('#hf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); Store.create('habit', f.get('title'), { goal: Number(f.get('goal')) || 7, color: f.get('color'), log: {} }); U.closeModal(); };
      });
    };
  }
};
function editRoutine(r) {
  const { esc } = U;
  U.modal(`<h2>${esc(r ? t('Edit routine') : t('New routine'))}</h2><form class="stack" id="rf">
    <label class="f">${esc(t('Name'))}<input class="i" name="title" required maxlength="80" value="${esc(r ? r.title : '')}"></label>
    <label class="f">${esc(t('When'))}<select class="i" name="when">${['morning', 'evening', 'other'].map(w => `<option value="${w}" ${r && r.data.when === w ? 'selected' : ''}>${esc(t(U.cap(w)))}</option>`).join('')}</select></label>
    <label class="f">${esc(t('Steps (one per line)'))}<textarea class="i" name="steps" rows="8">${esc(r ? (r.data.steps || []).map(s => s.text).join('\n') : '')}</textarea></label>
    <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div></form>`, (c) => {
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('#rf').onsubmit = (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const lines = String(f.get('steps')).split('\n').map(s => s.trim()).filter(Boolean);
      const old = r ? r.data.steps || [] : [];
      const steps = lines.map(text => (old.find(o => o.text === text) || { id: U.uid(), text }));
      if (r) Store.update(r.id, { title: f.get('title'), data: { when: f.get('when'), steps } });
      else Store.create('routine', f.get('title'), { when: f.get('when'), steps, log: {} });
      U.closeModal();
    };
  });
}
