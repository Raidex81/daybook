// Views: Checklists, Notes (keyboard or pen), Sticker pack, Print templates, Tables,
// People & sharing, Settings, Welcome guide and the first-run setup.
'use strict';

// ---------- CHECKLISTS ----------
function checklistTemplates() {
  const tr = (I18N.content[I18N.lang] || {}).checklists || {};
  return D.CHECKLISTS.map(c => Object.assign({}, c, tr[c.id] || {}));
}
V.checklists = {
  title: () => t('Checklists'),
  sub: () => t('For what repeats — and what always gets forgotten'),
  render(el) {
    const { esc } = U;
    const mine = Store.all('list').filter(l => l.data.type === 'checklist');
    el.innerHTML = `<h2 style="font-size:18px;margin:4px 0 12px">${esc(t('Ready-made'))}</h2>
      <div class="grid" style="margin-bottom:24px">${checklistTemplates().map(c => `<div class="card tape" style="--c:var(--sky)"><h3>${esc(c.name)}</h3>
        <p class="small muted">${c.groups.map(g => esc(g[0])).join(' · ')}</p><p class="small muted">${esc(tn(c.groups.reduce((n, g) => n + g[1].length, 0), 'item', 'items'))}</p>
        <button class="btn pri" data-use="${esc(c.id)}">${esc(t('Use this list'))}</button></div>`).join('')}</div>
      <div class="toolbar"><h2 style="font-size:18px;margin:0">${esc(t('My checklists'))}</h2><span class="sp"></span><button class="btn" data-blank>${U.icon('plus')}${esc(t('Blank checklist'))}</button></div>
      ${mine.length ? `<div class="grid">${mine.map(l => listCard(l).replace('<div class="row end" style="margin-top:8px">', `<div class="row end" style="margin-top:8px">${Store.canEdit(l) && (l.data.rows || []).some(r => r.done) ? `<button class="btn ghost" data-reset="${esc(l.id)}">${esc(t('Untick all'))}</button>` : ''}`)).join('')}</div>` : `<div class="empty">${esc(t('Pick a ready-made list above — it becomes yours to change.'))}</div>`}`;
    el.querySelectorAll('[data-use]').forEach(b => b.onclick = () => {
      const c = checklistTemplates().find(x => x.id === b.dataset.use);
      const rows = c.groups.flatMap(([g, items]) => items.map(text => ({ id: U.uid(), text, done: false, group: g })));
      Store.create('list', c.name, { type: 'checklist', template: c.id, rows });
      U.toast(t('“{l}” added to your checklists', { l: c.name }));
    });
    el.querySelector('[data-blank]').onclick = () => promptText(t('Blank checklist'), t('e.g. Car service, Christmas'), '', (v) => Store.create('list', v, { type: 'checklist', rows: [] }));
    el.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => Store.update(b.dataset.reset, d => d.rows.forEach(r => { r.done = false; })));
    bindListCards(el);
  }
};

// ---------- NOTES ----------
let noteDay = null, notePen = { color: '#23263a', size: 3, erase: false };
V.notes = {
  title: () => t('Notes'),
  sub: () => Store.settings().mode === 'pen' ? t('Write with your pen or finger, decorate with stickers') : t('Type freely, switch to pen any time'),
  render(el) {
    const { esc, icon } = U;
    if (!noteDay) noteDay = U.iso();
    const note = Store.all('note').find(n => n.data.date === noteDay);
    const mode = (note && note.data.mode) || (Store.settings().mode === 'pen' ? 'ink' : 'type');
    const recent = Store.all('note').filter(n => (n.data.text || n.data.ink || (n.data.stickers || []).length)).sort((a, b) => b.data.date.localeCompare(a.data.date)).slice(0, 12);
    const ro = note && !Store.canEdit(note);
    el.innerHTML = `
      <div class="toolbar">
        <button class="icon-btn" data-nd="-1" aria-label="${esc(t('Previous day'))}">${icon('left')}</button>
        <input type="date" class="i" style="max-width:180px" id="nd" value="${noteDay}">
        <button class="icon-btn" data-nd="1" aria-label="${esc(t('Next day'))}">${icon('right')}</button>
        ${note ? UI.shareBadge(note) : ''}<span class="sp"></span>
        <div class="seg"><button class="${mode === 'type' ? 'on' : ''}" data-mode="type">${icon('type')} ${esc(t('Keyboard'))}</button><button class="${mode === 'ink' ? 'on' : ''}" data-mode="ink">${icon('pen')} ${esc(t('Pen'))}</button></div>
        ${note && Store.mine(note) ? UI.shareBtn(note) : ''}
      </div>
      <div class="pen-tools" style="margin-bottom:10px" ${mode === 'ink' && !ro ? '' : 'hidden'}>
        ${['#23263a', '#ef6351', '#2b8a87', '#5b8def', '#9b6bcc', '#f2b134'].map(c => `<button class="swatch ${!notePen.erase && notePen.color === c ? 'on' : ''}" style="background:${c}" data-pc="${c}" aria-label="${esc(t('Colour'))}"></button>`).join('')}
        <select class="i" id="psize" style="width:auto">${[2, 3, 5, 8, 14].map(s => `<option value="${s}" ${notePen.size === s ? 'selected' : ''}>${s}px</option>`).join('')}</select>
        <button class="icon-btn ${notePen.erase ? 'on' : ''}" data-erase title="${esc(t('Eraser'))}" style="${notePen.erase ? 'background:var(--paper2);color:var(--ink)' : ''}">${icon('eraser')}</button>
        <button class="icon-btn" data-undo title="${esc(t('Undo'))}">${icon('undo')}</button>
        <button class="btn ghost" data-clear-ink>${esc(t('Clear drawing'))}</button>
      </div>
      <div class="note-wrap">
        <div><div class="page mode-${mode}" id="page" style="aspect-ratio:3/4">
          <textarea id="ntext" ${ro ? 'readonly' : ''} placeholder="${esc(t('Dear diary…'))}">${esc(note ? note.data.text || '' : '')}</textarea>
          <canvas id="ink" width="1200" height="1600"></canvas>
          ${(note ? note.data.stickers || [] : []).map((s, i) => { const st = Stickers.byId(s.sid); return st ? `<div class="stk" data-si="${i}" style="left:${s.x}%;top:${s.y}%;width:${s.w}%"><img alt="" src="${Stickers.dataUrl(st.svg)}"></div>` : ''; }).join('')}
        </div>
        <p class="small muted" id="stk-hint">${esc(t('Drag stickers to move them. Select one and press Delete to remove it, or + / − to resize.'))}</p></div>
        <div class="stack">
          <div class="card"><h3>${esc(t('Stickers'))}</h3><div class="tray">${Stickers.pack().filter(s => s.group !== 'Colours' || s.id.startsWith('tape')).map(s => `<button data-add-stk="${esc(s.id)}" ${ro ? 'disabled' : ''} aria-label="${esc(t('Add sticker'))}"><img alt="" src="${Stickers.dataUrl(s.svg)}"></button>`).join('')}</div></div>
          <div class="card"><h3>${esc(t('Recent pages'))}</h3>${recent.length ? `<ul class="checks">${recent.map(n => `<li><a href="#notes" data-go="${esc(n.data.date)}" class="t">${esc(U.fmtDate(n.data.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</a></li>`).join('')}</ul>` : `<p class="muted small">${esc(t('Your written pages show here.'))}</p>`}</div>
        </div>
      </div>`;

    const ensure = () => Store.all('note').find(n => n.data.date === noteDay) || Store.create('note', U.fmtDate(noteDay, { day: 'numeric', month: 'long', year: 'numeric' }), { date: noteDay, text: '', ink: '', stickers: [], mode });
    el.querySelectorAll('[data-nd]').forEach(b => b.onclick = () => { noteDay = U.iso(U.addDays(U.parse(noteDay), Number(b.dataset.nd))); V.notes.render(el); });
    el.querySelector('#nd').onchange = (e) => { if (e.target.value) { noteDay = e.target.value; V.notes.render(el); } };
    el.querySelectorAll('[data-go]').forEach(a => a.onclick = (e) => { e.preventDefault(); noteDay = a.dataset.go; V.notes.render(el); });
    el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { const n = ensure(); Store.update(n.id, d => { d.mode = b.dataset.mode; }); });
    const ta = el.querySelector('#ntext');
    ta.oninput = U.debounce(() => { const n = ensure(); Store.update(n.id, d => { d.text = ta.value; }, { silent: true }); }, 400);

    // --- ink ---
    const cv = el.querySelector('#ink'), ctx = cv.getContext('2d');
    if (note && note.data.ink) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0); img.src = note.data.ink; }
    const undo = [];
    const saveInkNow = () => { const n = ensure(); Store.update(n.id, d => { d.ink = cv.toDataURL('image/png'); }, { silent: true }); };
    const saveInk = saveInkNow;
    let drawing = false, last = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    if (!ro) {
      cv.onpointerdown = (e) => {
        if (mode !== 'ink') return;
        drawing = true; cv.setPointerCapture(e.pointerId); last = pos(e);
        undo.push(ctx.getImageData(0, 0, cv.width, cv.height)); if (undo.length > 20) undo.shift();
      };
      cv.onpointermove = (e) => {
        if (!drawing) return;
        const p = pos(e), pr = e.pointerType === 'pen' ? (e.pressure || .5) * 2 : 1;
        ctx.globalCompositeOperation = notePen.erase ? 'destination-out' : 'source-over';
        ctx.strokeStyle = notePen.color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.lineWidth = (notePen.erase ? notePen.size * 6 : notePen.size) * pr * (cv.width / cv.getBoundingClientRect().width);
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
      };
      cv.onpointerup = cv.onpointercancel = () => { if (drawing) { drawing = false; saveInkNow(); } };
    }
    el.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { notePen.color = b.dataset.pc; notePen.erase = false; V.notes.render(el); });
    const ps = el.querySelector('#psize'); if (ps) ps.onchange = () => { notePen.size = Number(ps.value); };
    const er = el.querySelector('[data-erase]'); if (er) er.onclick = () => { notePen.erase = !notePen.erase; V.notes.render(el); };
    const un = el.querySelector('[data-undo]'); if (un) un.onclick = () => { const s = undo.pop(); if (s) { ctx.putImageData(s, 0, 0); saveInk(); } };
    const cl = el.querySelector('[data-clear-ink]'); if (cl) cl.onclick = () => { undo.push(ctx.getImageData(0, 0, cv.width, cv.height)); ctx.clearRect(0, 0, cv.width, cv.height); saveInk(); };

    // --- stickers on the page ---
    const page = el.querySelector('#page');
    el.querySelectorAll('[data-add-stk]').forEach(b => b.onclick = () => {
      const n = ensure(); const id = b.dataset.addStk;
      const w = id.startsWith('banner') || id.startsWith('tape') ? 34 : id.startsWith('label') ? 22 : 14;
      Store.update(n.id, d => { (d.stickers = d.stickers || []).push({ sid: id, x: 50 - w / 2 + (Math.random() * 10 - 5), y: 40 + Math.random() * 10, w }); });
    });
    let sel = null;
    page.querySelectorAll('.stk').forEach(s => {
      s.tabIndex = 0;
      s.onpointerdown = (e) => {
        if (ro) return;
        e.preventDefault(); page.querySelectorAll('.stk').forEach(x => x.classList.remove('sel')); s.classList.add('sel'); sel = s; s.focus();
        const r = page.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = parseFloat(s.style.left), oy = parseFloat(s.style.top);
        s.setPointerCapture(e.pointerId);
        s.onpointermove = (m) => { s.style.left = (ox + (m.clientX - sx) / r.width * 100) + '%'; s.style.top = (oy + (m.clientY - sy) / r.height * 100) + '%'; };
        s.onpointerup = () => { s.onpointermove = null; const i = Number(s.dataset.si); Store.update(note.id, d => { d.stickers[i].x = parseFloat(s.style.left); d.stickers[i].y = parseFloat(s.style.top); }, { silent: true }); };
      };
      s.onkeydown = (k) => {
        const i = Number(s.dataset.si);
        if (k.key === 'Delete' || k.key === 'Backspace') { Store.update(note.id, d => { d.stickers.splice(i, 1); }); }
        if (k.key === '+' || k.key === '=') Store.update(note.id, d => { d.stickers[i].w = Math.min(90, d.stickers[i].w * 1.15); });
        if (k.key === '-') Store.update(note.id, d => { d.stickers[i].w = Math.max(4, d.stickers[i].w / 1.15); });
      };
    });
  }
};

// ---------- STICKER PACK ----------
V.stickers = {
  title: () => t('Sticker pack'),
  sub: () => t('Transparent PNGs for your notes app — or put them on a page here'),
  render(el) {
    const { esc, icon } = U;
    const pack = Stickers.pack();
    const groups = ['Colours', 'Icons', 'Banners', 'Labels'];
    el.innerHTML = `<div class="toolbar"><button class="btn pri" data-all>${icon('down')}${esc(t('Save all as PNG'))}</button><span class="muted small">${esc(t('Works in GoodNotes, Notability, OneNote, Samsung Notes and any app that takes images.'))}</span></div>
      ${groups.map(g => `<h2 style="font-size:18px;margin:18px 0 10px">${esc(t(g))}</h2><div class="sticker-grid">${pack.filter(s => s.group === g).map(s => `<div class="sticker"><div class="art">${s.svg}</div>
        <div class="row"><button class="btn" data-png="${esc(s.id)}">${esc(t('PNG'))}</button><button class="btn ghost" data-put="${esc(s.id)}" title="${esc(t("Put on today's page"))}">${icon('plus')}</button></div></div>`).join('')}</div>`).join('')}`;
    el.querySelectorAll('[data-png]').forEach(b => b.onclick = async () => {
      const s = Stickers.byId(b.dataset.png);
      const p = await window.daybook.saveFile({ name: `daybook-${s.id}.png`, data: await Stickers.toPng(s.svg), encoding: 'base64' });
      if (p) U.toast(t('Saved'));
    });
    el.querySelector('[data-all]').onclick = async () => {
      U.toast(t('Preparing {n} stickers…', { n: pack.length }));
      const files = [];
      for (const s of pack) files.push({ name: `${t(s.group)}-${s.id}.png`, data: await Stickers.toPng(s.svg), encoding: 'base64' });
      const dir = await window.daybook.saveMany(files, t('Yliop stickers'));
      if (dir) U.toast(t('Saved to {p}', { p: dir }));
    };
    el.querySelectorAll('[data-put]').forEach(b => b.onclick = () => {
      const day = U.iso();
      let n = Store.all('note').find(x => x.data.date === day);
      if (!n) n = Store.create('note', U.fmtDate(day, { day: 'numeric', month: 'long', year: 'numeric' }), { date: day, text: '', ink: '', stickers: [] });
      const id = b.dataset.put, w = id.startsWith('banner') || id.startsWith('tape') ? 34 : id.startsWith('label') ? 22 : 14;
      Store.update(n.id, d => { (d.stickers = d.stickers || []).push({ sid: id, x: 30 + Math.random() * 20, y: 10 + Math.random() * 30, w }); });
      U.toast(t("Added to today's page"), { label: t('Open'), run: () => { noteDay = day; location.hash = 'notes'; } });
    });
  }
};

// ---------- PRINT TEMPLATES ----------
let printKind = 'menu', printBlank = false, printPick = {};
V.print = {
  title: () => t('Print templates'),
  sub: () => t('A4 sheets for the fridge — filled in or blank'),
  render(el) {
    const { esc, icon } = U;
    if (window.printPreset) { const p = window.printPreset; window.printPreset = null; if (p.kind === 'menu') { printKind = 'menu'; printPick.week = p.week; } else { const l = Store.get(p.id); printKind = l && l.data.type === 'checklist' ? 'checklist' : 'shopping'; printPick.list = p.id; } printBlank = false; }
    const kinds = [['menu', t('Weekly menu')], ['shopping', t('Shopping list')], ['routines', t('Routines')], ['schedule', t('Weekly schedule')], ['checklist', t('Checklist')]];
    const weeks = Array.from({ length: 6 }, (_, k) => U.iso(U.addDays(U.weekStart(), 7 * (k - 1))));
    if (!printPick.week) printPick.week = weeks[1];
    const shopping = Store.all('list').filter(l => l.data.type === 'shopping'), checklists = Store.all('list').filter(l => l.data.type === 'checklist');
    const pickList = printKind === 'shopping' ? shopping : printKind === 'checklist' ? checklists : [];
    if (pickList.length && !pickList.find(l => l.id === printPick.list)) printPick.list = pickList[0].id;
    el.innerHTML = `<div class="toolbar"><div class="seg">${kinds.map(([k, l]) => `<button class="${printKind === k ? 'on' : ''}" data-k="${k}">${esc(l)}</button>`).join('')}</div></div>
      <div class="toolbar">
        ${['menu', 'schedule', 'routines'].includes(printKind) ? `<select class="i" id="pw" style="width:auto">${weeks.map(w => `<option value="${w}" ${w === printPick.week ? 'selected' : ''}>${esc(t('Week of {d}', { d: U.fmtDate(w, { day: 'numeric', month: 'short' }) }))}</option>`).join('')}</select>` : ''}
        ${pickList.length ? `<select class="i" id="pl" style="width:auto">${pickList.map(l => `<option value="${esc(l.id)}" ${l.id === printPick.list ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select>` : ''}
        <label class="choice" style="padding:6px 12px"><input type="checkbox" id="pb" ${printBlank ? 'checked' : ''}>${esc(t('Blank template'))}</label>
        <span class="sp"></span><button class="btn" data-pdf>${icon('pdf')}${esc(t('Save as PDF'))}</button><button class="btn pri" data-print>${icon('print')}${esc(t('Print'))}</button>
      </div>
      <div class="sheet-wrap" id="sw"><div id="sheets">${sheetFor(printKind)}</div></div>`;
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { printKind = b.dataset.k; V.print.render(el); });
    const pw = el.querySelector('#pw'); if (pw) pw.onchange = () => { printPick.week = pw.value; V.print.render(el); };
    const pl = el.querySelector('#pl'); if (pl) pl.onchange = () => { printPick.list = pl.value; V.print.render(el); };
    el.querySelector('#pb').onchange = (e) => { printBlank = e.target.checked; V.print.render(el); };
    const fit = () => { const sw = el.querySelector('#sw'); if (!sw) return; const s = Math.min(1, (sw.clientWidth - 40) / 794); el.querySelectorAll('#sheets .sheet').forEach(sh => { sh.style.transform = `scale(${s})`; sh.style.marginBottom = `${-(1 - s) * 1123}px`; }); };
    new ResizeObserver(fit).observe(el.querySelector('#sw')); fit();
    const go = async (pdf) => {
      const root = document.getElementById('print-root');
      root.innerHTML = el.querySelector('#sheets').innerHTML;
      root.querySelectorAll('.sheet').forEach(s => { s.style.transform = ''; s.style.marginBottom = ''; });
      try { if (pdf) { const p = await window.daybook.printPdf(kinds.find(k => k[0] === printKind)[1]); if (p) U.toast(t('Saved')); } else await window.daybook.print(); }
      finally { root.innerHTML = ''; }
    };
    el.querySelector('[data-print]').onclick = () => go(false);
    el.querySelector('[data-pdf]').onclick = () => go(true);
  }
};
function sheetFor(kind) {
  const { esc } = U;
  const s = Store.settings(); const nm = s.name;
  const head = (title, sub) => `<div class="band"></div><h1>${esc(nm ? t('{name} · {what}', { name: nm, what: title }) : title)}</h1><p class="sub">${esc(sub || '')}</p>`;
  const ws = printPick.week, wsD = U.parse(ws);
  const weekLabel = t('Week of {d}', { d: U.fmtDate(ws, { day: 'numeric', month: 'long', year: 'numeric' }) });
  if (kind === 'menu') {
    const m = printBlank ? null : Q.menuFor(ws); const days = (m && m.data.days) || {};
    return `<div class="sheet">${head(t('Weekly menu'), printBlank ? '' : weekLabel)}<table><thead><tr><th style="width:24%"></th><th>${esc(t('Lunch'))}</th><th>${esc(t('Dinner'))}</th></tr></thead><tbody>
      ${U.dowLong().map((d, i) => `<tr style="height:24mm"><th>${esc(d)}${printBlank ? '' : `<br><span style="font-weight:400;color:#888">${esc(U.fmtDate(U.iso(U.addDays(wsD, i)), { day: 'numeric', month: 'short' }))}</span>`}</th><td>${esc((days[i] || {}).lunch || '')}</td><td>${esc((days[i] || {}).dinner || '')}</td></tr>`).join('')}
      </tbody></table><h3 style="margin:8mm 0 2mm">${esc(t('To buy'))}</h3><ul class="lines">${Array.from({ length: 10 }, () => '<li><span class="box"></span></li>').join('')}</ul></div>`;
  }
  if (kind === 'shopping' || kind === 'checklist') {
    const l = printBlank ? null : Store.get(printPick.list);
    const rows = l ? (l.data.rows || []).filter(r => !r.done) : [];
    const blankN = Math.max(0, (kind === 'shopping' ? 44 : 30) - rows.length);
    let lastG = null;
    const lis = rows.map(r => { let g = ''; if (r.group && r.group !== lastG) { lastG = r.group; g = `<li style="font-weight:700;border:0">${esc(r.group)}</li>`; } return g + `<li><span class="box"></span>${esc(r.text)}</li>`; }).join('') + Array.from({ length: blankN }, () => '<li><span class="box"></span></li>').join('');
    return `<div class="sheet">${head(l ? l.title : kind === 'shopping' ? t('Shopping list') : t('Checklist'), l ? U.fmtDate(U.iso(), { day: 'numeric', month: 'long', year: 'numeric' }) : '')}<ul class="lines">${lis}</ul></div>`;
  }
  if (kind === 'routines') {
    const rs = printBlank || !Store.all('routine').length ? [{ title: t('Morning routine'), data: { steps: Array.from({ length: 8 }, () => ({ text: '' })) } }, { title: t('Evening routine'), data: { steps: Array.from({ length: 8 }, () => ({ text: '' })) } }] : Store.all('routine');
    return `<div class="sheet">${head(t('Routines'), printBlank ? '' : weekLabel)}${rs.map(r => `<h3 style="margin:6mm 0 2mm">${esc(r.title)}</h3><table><thead><tr><th style="width:40%"></th>${U.dow().map(d => `<th style="text-align:center">${esc(d)}</th>`).join('')}</tr></thead><tbody>
      ${(r.data.steps || []).map(st => `<tr style="height:9mm"><td>${esc(st.text)}</td>${U.dow().map(() => '<td style="text-align:center;vertical-align:middle"><span class="box"></span></td>').join('')}</tr>`).join('')}</tbody></table>`).join('')}</div>`;
  }
  // weekly schedule 7:00–22:00
  const plans = printBlank ? [] : Store.all('plan').filter(p => p.data.date >= ws && p.data.date <= U.iso(U.addDays(wsD, 6)));
  const hours = Array.from({ length: 16 }, (_, k) => k + 7);
  const cell = (i, h) => plans.filter(p => p.data.date === U.iso(U.addDays(wsD, i)) && p.data.time && Number(p.data.time.slice(0, 2)) === h).map(p => `<div style="font-size:8.5pt;line-height:1.2"><b>${esc(p.data.time)}</b> ${esc(p.title)}</div>`).join('');
  const untimed = (i) => plans.filter(p => p.data.date === U.iso(U.addDays(wsD, i)) && !p.data.time).map(p => `<div style="font-size:8.5pt">${esc(p.title)}</div>`).join('');
  return `<div class="sheet">${head(t('Weekly schedule'), printBlank ? '' : weekLabel)}<table><thead><tr><th style="width:11%"></th>${U.dow().map((d, i) => `<th>${esc(d)}${printBlank ? '' : ' ' + U.addDays(wsD, i).getDate()}</th>`).join('')}</tr></thead><tbody>
    <tr><th style="font-size:8.5pt">${esc(t('All day'))}</th>${U.dow().map((_, i) => `<td>${untimed(i)}</td>`).join('')}</tr>
    ${hours.map(h => `<tr style="height:12.5mm"><th>${U.pad(h)}:00</th>${U.dow().map((_, i) => `<td>${cell(i, h)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- TABLES ----------
V.tables = {
  title: () => t('Tables (Excel/Sheets)'),
  sub: () => t('Expenses and habits in a spreadsheet that adds up by itself, with charts'),
  render(el) {
    const { esc, icon } = U;
    el.innerHTML = `<div class="cols"><div class="stack">
      <div class="card tape" style="--c:var(--leaf)"><h2>${esc(t('The Yliop workbook'))}</h2>
        <p>${esc(t('One file with an Expenses sheet, a Habits sheet and a Summary with charts. Type in the coloured cells; totals, balances and charts update on their own.'))}</p>
        <button class="btn pri" data-wb>${icon('down')}${esc(t('Save the workbook'))}</button></div>
      <div class="card"><h2>${esc(t('Bring your Yliop data in'))}</h2>
        <ol class="guide-steps">
          <li><div><b>${esc(t('Export'))}</b><p>${esc(t('Use the buttons on the right to save your expenses or habits as a CSV file.'))}</p></div></li>
          <li><div><b>${esc(t('Excel'))}</b><p>${esc(t('Open the CSV, select the rows, copy, and paste them into the first empty row of the matching sheet in the workbook.'))}</p></div></li>
          <li><div><b>${esc(t('Google Sheets'))}</b><p>${esc(t('Upload the workbook to Google Drive and open it with Google Sheets, then File › Import the CSV into the matching sheet.'))}</p></div></li>
        </ol></div></div>
      <div class="stack"><div class="card"><h2>${esc(t('Export as CSV'))}</h2>
        <div class="stack">${Q.wallets().map(w => `<button class="btn" data-exp="${esc(w.id)}">${icon('down')}${esc(t('Expenses: {w}', { w: w.title }))}</button>`).join('')}
        <button class="btn" data-hab>${icon('down')}${esc(t('Habits (last 8 weeks)'))}</button></div></div></div></div>`;
    el.querySelector('[data-wb]').onclick = async () => { const p = await window.daybook.saveWorkbook(I18N.lang); if (p) U.toast(t('Saved')); };
    el.querySelectorAll('[data-exp]').forEach(b => b.onclick = () => exportExpenses(Store.get(b.dataset.exp)));
    el.querySelector('[data-hab]').onclick = async () => {
      const hs = Store.all('habit'); const start = U.addDays(U.weekStart(), -49);
      const rows = [[t('Date'), ...hs.map(h => h.title)]];
      for (let k = 0; k < 56; k++) { const d = U.iso(U.addDays(start, k)); if (d > U.iso()) break; rows.push([d, ...hs.map(h => ((h.data.log || {})[d] ? 1 : 0))]); }
      const p = await window.daybook.saveFile({ name: `${t('Habits')}.csv`, data: U.toCsv(rows) }); if (p) U.toast(t('Saved'));
    };
  }
};

// ---------- PEOPLE & SHARING ----------
V.people = {
  title: () => t('People & sharing'),
  sub: () => t('Choose exactly who sees each plan, list, wallet, menu or page'),
  render(el) {
    const { esc, icon } = U;
    if (!Cloud.configured) {
      el.innerHTML = `<div class="card" style="max-width:640px"><h2>${esc(t('Sharing is not switched on in this copy'))}</h2><p>${esc(t('Yliop works fully on this computer. To share with friends, whoever built this copy of the app adds the Supabase details in src/js/config.js (see README.md).'))}</p></div>`;
      return;
    }
    const u = Cloud.user();
    if (!u) {
      el.innerHTML = `<div class="cols"><form class="card stack" id="auth"><h2>${esc(t('Sign in or create an account'))}</h2>
        <p class="muted">${esc(t('Your diary stays on this computer either way. An account lets you share chosen things with chosen people and use Yliop on more than one computer.'))}</p>
        <label class="f">${esc(t('Your name (shown to people you share with)'))}<input class="i" name="name" maxlength="80" value="${esc(Store.settings().name)}"></label>
        <label class="f">${esc(t('Email'))}<input class="i" name="email" type="email" required autocomplete="email"></label>
        <label class="f">${esc(t('Password (8+ characters)'))}<input class="i" name="pw" type="password" minlength="8" required autocomplete="current-password"></label>
        <div class="row"><button class="btn pri" data-act="in">${esc(t('Sign in'))}</button><button class="btn" data-act="up">${esc(t('Create account'))}</button><span class="sp"></span><button type="button" class="btn ghost" data-forgot>${esc(t('Forgot password?'))}</button></div>
        <p class="small" id="auth-msg" role="status"></p></form>
        <div class="card"><h2>${esc(t('How sharing works'))}</h2><ol class="guide-steps">
          <li><div><b>${esc(t('Both of you create an account'))}</b><p>${esc(t('Each friend installs Yliop and signs up with their email.'))}</p></div></li>
          <li><div><b>${esc(t('Add them to your people'))}</b><p>${esc(t('Type the email they used. Nobody can find you unless they know your exact email.'))}</p></div></li>
          <li><div><b>${esc(t('Share item by item'))}</b><p>${esc(t('Press the share button on any plan, list, wallet, menu, routine, habit, recipe or note page, tick who sees it and whether they can edit.'))}</p></div></li></ol></div></div>`;
      const f = el.querySelector('#auth'), msg = el.querySelector('#auth-msg');
      let act = 'in';
      f.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { act = b.dataset.act; });
      f.onsubmit = async (e) => {
        e.preventDefault(); const d = new FormData(f); msg.textContent = t('One moment…');
        try {
          if (act === 'up' && !(String(d.get('pw')).length >= 10 && /[A-Za-zÀ-ÿ]/.test(d.get('pw')) && /\d/.test(d.get('pw')))) { msg.textContent = t('For a new account, use a password with at least 10 characters, letters and numbers.'); return; }
          if (act === 'up') { const r = await Cloud.signUp(d.get('email'), d.get('pw'), d.get('name')); msg.textContent = r === 'confirm' ? t('Check your inbox and click the confirmation link, then sign in here.') : ''; }
          else await Cloud.signIn(d.get('email'), d.get('pw'));
        } catch (err) { msg.textContent = err.message; }
      };
      el.querySelector('[data-forgot]').onclick = () => Recover.start(f.email.value);
      mountAccounts(el);
      return;
    }
    const people = Cloud.getPeople();
    const sharedByMe = Store.all().filter(i => Store.mine(i) && (i.shares || []).length);
    const sharedWithMe = Store.all().filter(i => !Store.mine(i));
    const kindName = (k) => ({ plan: t('Plan'), list: t('List'), routine: t('Routine'), habit: t('Habit'), wallet: t('Wallet'), menu: t('Menu'), recipe: t('Recipe'), note: t('Note page') }[k] || k);
    el.innerHTML = `<div class="cols"><div class="stack">
      <div class="card"><h2>${esc(t('Your people'))}</h2>
        <form class="add-row" id="addp"><input class="i" type="email" required placeholder="${esc(t("Friend's email"))}" aria-label="${esc(t("Friend's email"))}"><button class="btn pri">${icon('plus')}${esc(t('Add'))}</button></form>
        <p class="small" id="addp-msg" role="status"></p>
        ${people.length ? `<ul class="checks">${people.map(p => `<li><span class="t"><b>${esc(p.display_name || p.email)}</b> <span class="small muted">${esc(p.email)}</span></span>${p.added ? `<button class="icon-btn" data-rmp="${esc(p.id)}" aria-label="${esc(t('Remove'))}">${icon('trash')}</button>` : `<span class="pill">${esc(t('shares with you'))}</span>`}</li>`).join('')}</ul>` : `<p class="muted">${esc(t('No one yet. Add a friend by the email they signed up with.'))}</p>`}</div>
      <div class="card"><h2>${esc(t('Shared by you'))}</h2>${sharedByMe.length ? `<ul class="checks">${sharedByMe.map(i => `<li><span class="t">${esc(i.title)} <span class="small muted">· ${esc(kindName(i.kind))} · ${esc(i.shares.map(s => Cloud.personName(s.user_id)).join(', '))}</span></span>${UI.shareBtn(i)}</li>`).join('')}</ul>` : `<p class="muted">${esc(t('Nothing yet — use the share button on anything in your diary.'))}</p>`}</div>
      <div class="card"><h2>${esc(t('Shared with you'))}</h2>${sharedWithMe.length ? `<ul class="checks">${sharedWithMe.map(i => `<li><span class="t">${esc(i.title)} <span class="small muted">· ${esc(kindName(i.kind))} · ${esc(i.owner_name || '')} · ${esc(i.can_edit ? t('can edit') : t('view only'))}</span></span><button class="btn ghost" data-leave="${esc(i.id)}">${esc(t('Leave'))}</button></li>`).join('')}</ul>` : `<p class="muted">${esc(t('When someone shares with you, it appears here and in the right section.'))}</p>`}</div>
      </div><div class="stack">
      <div class="card"><h2>${esc(t('Account'))}</h2><p><b>${esc(u.name || Store.settings().name)}</b><br><span class="muted">${esc(u.email)}</span></p>
        <p class="small muted">${esc(Cloud.status() === 'error' ? t('Sync problem: {e}', { e: Cloud.statusMsg() }) : Cloud.statusMsg() ? t('Last synced at {t}', { t: Cloud.statusMsg() }) : '')}</p>
        <div class="row"><button class="btn" data-sync>${icon('sync')}${esc(t('Sync now'))}</button><button class="btn" data-rename>${esc(t('Change name'))}</button><button class="btn" data-chpw>${icon('lock')}${esc(t('Change password'))}</button><button class="btn ghost danger" data-out>${esc(t('Sign out'))}</button></div></div></div></div>`;
    el.querySelector('#addp').onsubmit = async (e) => {
      e.preventDefault(); const m = el.querySelector('#addp-msg'); const v = e.target.querySelector('input').value.trim();
      m.textContent = t('One moment…');
      try { const p = await Cloud.addPerson(v); U.toast(t('{n} added', { n: p.display_name || v })); V.people.render(el); } catch (err) { m.textContent = err.message; }
    };
    el.querySelectorAll('[data-rmp]').forEach(b => b.onclick = async () => { if (await U.ask(t('Remove this person?'), t('Things you already shared stay shared until you unshare them.'), t('Remove'))) { await Cloud.removePerson(b.dataset.rmp); V.people.render(el); } });
    el.querySelectorAll('[data-leave]').forEach(b => b.onclick = async () => { if (await U.ask(t('Leave this shared item?'), t('It disappears from your diary. The owner keeps it.'), t('Leave'))) await Cloud.leave(b.dataset.leave); });
    el.querySelector('[data-sync]').onclick = () => Cloud.syncNow();
    el.querySelector('[data-chpw]').onclick = () => Recover.change();
    el.querySelector('[data-rename]').onclick = () => promptText(t('Change name'), '', u.name || Store.settings().name, async (v) => { try { await Cloud.setDisplayName(v); V.people.render(el); } catch (err) { U.toast(err.message); } });
    el.querySelector('[data-out]').onclick = async () => { if (await U.ask(t('Sign out?'), t('Your own things stay on this computer. Things others shared with you are removed until you sign in again.'), t('Sign out'))) Cloud.signOut(); };
    mountAccounts(el);
  }
};

// Yliop accounts on this computer (PC only): each has its own diary and stays signed in, so
// switching takes one click and no password.
function mountAccounts(el) {
  const P = window.daybook.profiles; if (!P) return;
  const { esc, icon } = U;
  const box = document.createElement('div'); box.className = 'card'; box.id = 'acc-card';
  (el.querySelector('.stack') || el.querySelector('.cols') || el).appendChild(box);
  P.list().then(({ active, list }) => {
    if (!document.body.contains(box)) return;
    const u = Cloud.user(), others = list.filter(x => x.key !== active);
    if (!u && !others.length) { box.remove(); return; }
    const label = (x) => x.key === 'local' ? t('Diary without an account') : (x.name ? `${x.name} · ${x.email}` : x.email);
    box.innerHTML = `<h2>${icon('lock')} ${esc(t('Yliop accounts on this computer'))}</h2>
      <p class="small muted">${esc(t('Each account has its own diary and stays signed in. Switch with one click, no password.'))}</p>
      <ul class="checks">
        ${u ? `<li><span class="t"><b>${esc(u.email)}</b> <span class="pill">${esc(t('In use'))}</span></span></li>` : ''}
        ${others.map(x => `<li><span class="t">${esc(label(x))}</span><button class="btn" data-acc-go="${esc(x.key)}">${esc(t('Switch'))}</button><button class="icon-btn" data-acc-rm="${esc(x.key)}" title="${esc(t('Remove from this computer'))}" aria-label="${esc(t('Remove from this computer'))}">×</button></li>`).join('')}
      </ul>
      ${u ? `<div class="row"><button class="btn" data-acc-new>${icon('plus')}${esc(t('Add another account'))}</button></div>` : ''}`;
    const go = async (key) => {
      try { await Store.flush(); if (key === 'new') sessionStorage.setItem('yliop:add-account', '1'); await P.switchTo(key); }
      catch (e) { sessionStorage.removeItem('yliop:add-account'); U.toast(e.message || String(e)); }
    };
    box.querySelectorAll('[data-acc-go]').forEach(b => b.onclick = () => go(b.dataset.accGo));
    const add = box.querySelector('[data-acc-new]'); if (add) add.onclick = () => go('new');
    box.querySelectorAll('[data-acc-rm]').forEach(b => b.onclick = async () => {
      const x = list.find(y => y.key === b.dataset.accRm);
      if (await U.ask(t('Remove {e} from this computer?', { e: x ? label(x) : '' }), x && x.key === 'local' ? t('This diary has no account, so it is deleted for good.') : t('Its diary stays in your Yliop account and comes back when you sign in again.'), t('Remove'))) { await P.forget(b.dataset.accRm); App.render(); }
    });
  }).catch(() => box.remove());
}

// The share dialog, opened from any share button.
window.openShare = async function openShare(id) {
  const { esc } = U;
  const it = Store.get(id); if (!it) return;
  if (!Cloud.configured || !Cloud.user()) {
    U.modal(`<h2>${esc(t('Share “{x}”', { x: it.title }))}</h2><p>${esc(t('To share, sign in first. Your diary stays on this computer.'))}</p><div class="row end"><button class="btn" data-x>${esc(t('Close'))}</button><a class="btn pri" href="#people" data-x>${esc(t('Go to People & sharing'))}</a></div>`, c => { c.querySelectorAll('[data-x]').forEach(b => b.onclick = U.closeModal); });
    return;
  }
  const draw = () => {
    const people = Cloud.getPeople(); const cur = Store.get(id).shares || [];
    U.modal(`<h2>${esc(t('Share “{x}”', { x: it.title }))}</h2>
      ${people.length ? `<div class="stack">${people.map(p => { const s = cur.find(x => x.user_id === p.id); return `<div class="choice"><input type="checkbox" data-p="${esc(p.id)}" ${s ? 'checked' : ''} aria-label="${esc(p.display_name || p.email)}"><span class="sp"><b>${esc(p.display_name || p.email)}</b><br><span class="small muted">${esc(p.email)}</span></span>
        <select class="i" style="width:auto" data-lvl="${esc(p.id)}" ${s ? '' : 'disabled'}><option value="view" ${s && !s.can_edit ? 'selected' : ''}>${esc(t('Can view'))}</option><option value="edit" ${s && s.can_edit ? 'selected' : ''}>${esc(t('Can edit'))}</option></select></div>`; }).join('')}</div>` : `<p class="muted">${esc(t('Add someone first.'))}</p>`}
      <form class="add-row" id="sp-add"><input class="i" type="email" placeholder="${esc(t("Add a friend's email"))}" required><button class="btn">${U.icon('plus')}</button></form>
      <p class="small" id="sp-msg" role="status"></p>
      <div class="row end"><button class="btn pri" data-x>${esc(t('Done'))}</button></div>`, (c) => {
      const msg = c.querySelector('#sp-msg');
      c.querySelector('[data-x]').onclick = U.closeModal;
      const apply = async (pid) => {
        const on = c.querySelector(`[data-p="${pid}"]`).checked, lvl = c.querySelector(`[data-lvl="${pid}"]`);
        lvl.disabled = !on; msg.textContent = t('Saving…');
        try { if (on) await Cloud.share(id, pid, lvl.value === 'edit'); else await Cloud.unshare(id, pid); msg.textContent = t('Saved'); }
        catch (err) { msg.textContent = err.message; }
      };
      c.querySelectorAll('[data-p]').forEach(cb => cb.onchange = () => apply(cb.dataset.p));
      c.querySelectorAll('[data-lvl]').forEach(s => s.onchange = () => apply(s.dataset.lvl));
      c.querySelector('#sp-add').onsubmit = async (e) => { e.preventDefault(); msg.textContent = t('One moment…'); try { await Cloud.addPerson(e.target.querySelector('input').value.trim()); draw(); } catch (err) { msg.textContent = err.message; } };
    });
  };
  draw();
  Cloud.loadPeople().then(() => { if (!document.getElementById('modal').hidden) draw(); }).catch(() => {});
};

// ---------- SETTINGS ----------
// Currency list: the common ones, then all others the system knows, each with its local name.
function currencyOptions(sel) {
  let all = [];
  try { all = Intl.supportedValuesOf('currency'); } catch { all = []; }
  let names = null; try { names = new Intl.DisplayNames([I18N.locale()], { type: 'currency' }); } catch {}
  const label = (c) => { const n = names ? names.of(c) : ''; return n && n !== c ? `${c} — ${n}` : c; };
  const rest = all.filter(c => !D.CURRENCIES.includes(c));
  const opt = (c) => `<option value="${c}" ${sel === c ? 'selected' : ''}>${U.esc(label(c))}</option>`;
  return D.CURRENCIES.map(opt).join('') + (rest.length ? `<option disabled>──────────</option>` + rest.map(opt).join('') : '');
}
V.settings = {
  title: () => t('Settings'),
  sub: () => t('Write it once — it appears everywhere in your diary'),
  render(el) {
    const { esc, icon } = U;
    const s = Store.settings();
    el.innerHTML = `<div class="cols"><div class="stack">
      <div class="card"><h2>${esc(t('You'))}</h2><div class="fgrid">
        <label class="f">${esc(t('Your name'))}<input class="i" id="s-name" maxlength="60" value="${esc(s.name)}"></label>
        <label class="f">${esc(t('Language'))}<select class="i" id="s-lang">${I18N.LANGS.map(l => `<option value="${l.id}" ${s.lang === l.id ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}</select></label>
        <label class="f">${esc(t('Currency'))}<select class="i" id="s-cur">${currencyOptions(s.currency)}</select></label></div></div>
      <div class="card"><h2>${esc(t('Expense categories'))}</h2><div class="chips" id="cats">${s.categories.map((c, i) => `<span class="chip">${esc(c)}<button data-rc="${i}" aria-label="${esc(t('Remove'))}">×</button></span>`).join('')}</div>
        <form class="add-row" id="addcat"><input class="i" maxlength="30" placeholder="${esc(t('New category'))}"><button class="btn">${icon('plus')}</button></form></div>
      <div class="card"><h2>${esc(t('Sections you use'))}</h2><p class="small muted">${esc(t('Hidden sections keep their data — switch them back on any time.'))}</p>
        <div class="choice-grid">${D.SECTIONS.filter(x => !x.fixed).map(x => `<label class="choice"><input type="checkbox" data-sec="${x.id}" ${s.sections[x.id] !== false ? 'checked' : ''}>${esc(t(x.label))}</label>`).join('')}</div></div>
    </div><div class="stack">
      <div class="card"><h2>${esc(t('Look and feel'))}</h2>
        <label class="f">${esc(t('Style'))}</label><div class="skins">${D.SKINS.map(([id, name, a1, a2, bg]) => `<button class="skin ${(s.skin || 'classic') === id ? 'on' : ''}" data-skin="${id}" style="--s1:${a1};--s2:${a2};--sb:${bg}"><span></span>${esc(id === 'classic' ? t('Classic') : name)}</button>`).join('')}</div>
        <label class="f">${esc(t('Text size'))}</label><div class="seg" style="margin:6px 0 14px">${[['normal', t('Normal')], ['large', t('Large')], ['xlarge', t('Extra large')]].map(([k, l]) => `<button class="${(s.size || 'normal') === k ? 'on' : ''}" data-size="${k}">${esc(l)}</button>`).join('')}</div>
        <label class="f">${esc(t('How you write'))}</label><div class="seg" style="margin:6px 0 14px"><button class="${s.mode === 'keyboard' ? 'on' : ''}" data-mode="keyboard">${icon('type')} ${esc(t('Keyboard'))}</button><button class="${s.mode === 'pen' ? 'on' : ''}" data-mode="pen">${icon('pen')} ${esc(t('Pen / touch'))}</button></div>
        ${s.skin && s.skin !== 'classic' ? `<p class="small muted">${esc(t('The style sets the colours. Choose Classic to pick your own colour and light or dark.'))}</p>` : `<label class="f">${esc(t('Colour'))}</label><div class="row" style="margin:6px 0 14px">${D.COLORS.map(c => `<button class="swatch ${s.accent === c ? 'on' : ''}" style="background:${c}" data-acc="${c}" aria-label="${c}"></button>`).join('')}</div>
        <label class="f">${esc(t('Theme'))}</label><div class="seg" style="margin-top:6px">${[['light', t('Light')], ['dark', t('Dark')], ['system', t('Same as computer')]].map(([k, l]) => `<button class="${s.theme === k ? 'on' : ''}" data-theme="${k}">${esc(l)}</button>`).join('')}</div>`}</div>
      ${Reminders.card()}
      ${window.daybook.lock ? Lock.card() : ''}
      <div class="card"><h2>${esc(t('Save a copy'))}</h2><p class="small muted">${esc(t('Yliop saves as you type and keeps a daily backup of the last 14 days. You can also save your whole diary to a file and open it on another computer.'))}</p>
        <div class="row"><button class="btn" data-export>${icon('down')}${esc(t('Save a copy'))}</button><button class="btn" data-import>${esc(t('Open a copy'))}</button>${U.WEB ? '' : `<button class="btn ghost" data-backups>${esc(t('Automatic backups'))}</button>`}</div></div>
      ${U.WEB ? `<div class="card"><h2>${icon('calendar')} Google Calendar</h2><p class="small muted">${esc(t('Google Calendar is connected on your PC. What it brings into Yliop reaches this phone through your account.'))}</p></div>` : `<div class="card" id="gcal-card"><h2>${icon('calendar')} Google Calendar</h2>${gcalCard()}</div>`}
      ${U.WEB ? `      <div class="card"><h2>${esc(t('Notifications'))}</h2><p class="small muted">${esc(t('Let Yliop show its reminders on this phone.'))}</p>
        <button class="btn" data-notif>${icon('bell')}${esc(t('Allow notifications'))}</button> <span class="small muted" id="notif-st"></span></div>
` : `      <div class="card"><h2>${esc(t('Reminders'))}</h2><p class="small muted">${esc(t('Payment reminders appear as computer notifications while Yliop is open. Opening it when the computer starts makes sure you get them.'))}</p>
        <label class="choice"><input type="checkbox" id="s-autostart">${esc(t('Open Yliop when the computer starts (minimised)'))}</label>
        <h3 style="margin-top:14px">${esc(t('Desktop widget'))}</h3><p class="small muted">${esc(t('A small window on your desktop with the next payments, events and tasks, and when. Drag it by the top bar to move it.'))}</p>
        <label class="choice"><input type="checkbox" id="s-widget">${esc(t('Show the widget on the desktop'))}</label>
        <label class="choice"><input type="checkbox" id="s-widget-top">${esc(t('Keep it above other windows'))}</label>
        <label class="f" style="margin-top:10px">${esc(t('Widget theme'))}</label><div class="wthemes">${WidgetFeed.THEMES.map(([id, name, a1, a2, bg]) => `<button class="wtheme ${(s.widgetTheme || 'neon') === id ? 'on' : ''}" data-wtheme="${id}" style="--a1:${a1};--a2:${a2};--bg:${bg}" aria-label="${esc(name)}"><span></span>${esc(name)}</button>`).join('')}</div></div>
      <div class="card"><h2>${esc(t('Updates'))}</h2><p class="small muted" id="upd-text">${esc(updText())}</p>
        <div class="row"><button class="btn" data-upd-check>${icon('sync')}${esc(t('Check for updates'))}</button>${['ready', 'manual'].includes(Updates.get().state) ? `<button class="btn pri" data-upd-go>${esc(Updates.get().state === 'ready' ? t('Restart and update') : t('Download'))}</button>` : ''}</div></div>
`}
      <div class="card"><h2>${esc(t('Start again'))}</h2><button class="btn" data-setup>${esc(t('Run the welcome setup again'))}</button> <span class="small muted" id="ver"></span></div>
    </div></div>`;
    const save = (patch) => Store.setSettings(patch);
    el.querySelector('#s-name').onchange = (e) => save({ name: e.target.value.trim() });
    el.querySelector('#s-lang').onchange = (e) => { I18N.lang = e.target.value; save({ lang: e.target.value }); };
    el.querySelector('#s-cur').onchange = (e) => save({ currency: e.target.value });
    el.querySelectorAll('[data-rc]').forEach(b => b.onclick = () => { const c = s.categories.slice(); c.splice(Number(b.dataset.rc), 1); save({ categories: c.length ? c : [t('Other')] }); });
    el.querySelector('#addcat').onsubmit = (e) => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (v && !s.categories.includes(v)) save({ categories: s.categories.concat(v) }); };
    el.querySelectorAll('[data-sec]').forEach(c => c.onchange = () => save({ sections: Object.assign({}, s.sections, { [c.dataset.sec]: c.checked }) }));
    el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => save({ mode: b.dataset.mode }));
    el.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => save({ accent: b.dataset.acc }));
    el.querySelectorAll('[data-size]').forEach(b => b.onclick = () => save({ size: b.dataset.size }));
    el.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => save({ theme: b.dataset.theme }));
    // A style also dresses the desktop widget the same way (it can still be changed there).
    el.querySelectorAll('[data-skin]').forEach(b => b.onclick = () => { const id = b.dataset.skin; save(Object.assign({ skin: id }, id !== 'classic' && WidgetFeed.THEMES.some(x => x[0] === id) ? { widgetTheme: id } : {})); WidgetFeed.push(); });
    if (window.daybook.lock) Lock.bind(el);
    // A copy of the whole diary can carry a password (strongly suggested: it has your money in it).
    el.querySelector('[data-export]').onclick = () => U.modal(`<h2>${esc(t('Save a copy'))}</h2><form class="stack" id="cpf" autocomplete="off">
        <p class="small muted">${esc(t('The copy has everything in your diary, money included. Protect it with a password so nobody else can open it. Without the password the copy can\'t be opened, not even by you.'))}</p>
        <label class="f">${esc(t('Password for the copy'))}<input class="i" name="p1" type="password" minlength="8" autocomplete="new-password"></label>
        <label class="f">${esc(t('Repeat the password'))}<input class="i" name="p2" type="password" autocomplete="new-password"></label>
        <p class="small" id="cpmsg" style="color:var(--bad)"></p>
        <div class="row end"><button type="button" class="btn ghost" data-nopw>${esc(t('Save without a password'))}</button><button class="btn pri">${icon('lock')}${esc(t('Save protected copy'))}</button></div></form>`, (c) => {
      const go = async (password) => { U.closeModal(); const p = await window.daybook.saveCopy({ name: `Yliop ${U.iso()}.json`, data: Store.exportAll(), password }); if (p) U.toast(t('Saved')); };
      c.querySelector('[data-nopw]').onclick = () => go('');
      c.querySelector('#cpf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); const a = String(f.get('p1')), b = String(f.get('p2'));
        if (a.length < 8) { c.querySelector('#cpmsg').textContent = t('Use at least 8 characters.'); return; }
        if (a !== b) { c.querySelector('#cpmsg').textContent = t('The two passwords are different.'); return; }
        go(a); };
    });
    el.querySelector('[data-import]').onclick = async () => {
      try {
        let o = await window.daybook.openJson();
        while (o && o.needsPassword) {
          const pw = await new Promise((res) => U.modal(`<h2>${esc(t('This copy is protected'))}</h2><form class="stack" id="opf"><label class="f">${esc(t('Password'))}<input class="i" name="p" type="password" required autofocus></label><div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Open'))}</button></div></form>`, (c) => {
            c.querySelector('[data-x]').onclick = () => { U.closeModal(); res(null); };
            c.querySelector('#opf').onsubmit = (e) => { e.preventDefault(); const v = new FormData(e.target).get('p'); U.closeModal(); res(v); };
          }));
          if (pw == null) return;
          o = await window.daybook.unlockCopy(pw);
          if (o && o.wrongPassword) { U.toast(t('Wrong password.')); o = { needsPassword: true }; }
        }
        if (o) { Store.importAll(o); U.toast(t('Copy opened and merged into your diary')); }
      } catch (err) { U.toast(err.message); }
    };
    const bk = el.querySelector('[data-backups]'); if (bk) bk.onclick = () => window.daybook.openBackups();
    el.querySelector('[data-setup]').onclick = () => { save({ setupDone: false }); };
    bindGcal(el);
    Reminders.bind(el);
    const nb = el.querySelector('[data-notif]');
    if (nb) {
      const na = window.daybook.notifyAccess;
      const show = (v) => { const q = el.querySelector('#notif-st'); if (q) q.textContent = v === 'unsupported' ? t('This browser cannot show notifications.') : v === 'granted' ? t('Allowed') : v === 'denied' ? t('Blocked in the phone settings') : ''; };
      if (na) na.state().then(show).catch(() => {});
      nb.onclick = async () => { if (na) show(await na.request().catch(() => 'denied')); };
    }
    if (!U.WEB) {
    const wgOn = el.querySelector('#s-widget'), wgTop = el.querySelector('#s-widget-top');
    if (window.daybook.widget) {
      const show = (st) => { wgOn.checked = !!st.on; wgTop.checked = !!st.top; wgTop.disabled = !st.on; };
      window.daybook.widget.get().then(show).catch(() => {});
      const setW = () => window.daybook.widget.set({ on: wgOn.checked, top: wgTop.checked }).then((st) => { show(st); if (st.on) WidgetFeed.push(); });
      wgOn.onchange = setW; wgTop.onchange = setW;
      el.querySelectorAll('[data-wtheme]').forEach(x => x.onclick = () => { save({ widgetTheme: x.dataset.wtheme }); WidgetFeed.push(); });
    } else { wgOn.disabled = true; wgTop.disabled = true; }
    const as = el.querySelector('#s-autostart');
    if (window.daybook.autoStart) { window.daybook.autoStart.get().then(on => { as.checked = !!on; }).catch(() => { as.disabled = true; }); as.onchange = () => { Store.setSettings({ autoStartSet: true }); window.daybook.autoStart.set(as.checked); }; } else as.disabled = true;
    el.querySelector('[data-upd-check]').onclick = () => { const p = el.querySelector('#upd-text'); p.textContent = t('Checking…'); Updates.check().then(() => { const q = el.querySelector('#upd-text'); if (q) q.textContent = updText(); }); };
    const ug = el.querySelector('[data-upd-go]'); if (ug) ug.onclick = () => window.daybook.installUpdate();
    }
    window.daybook.info().then(i => { const v = el.querySelector('#ver'); if (v) v.textContent = 'Yliop ' + i.version; }).catch(() => {});
  }
};

function gcalCard() {
  const { esc } = U; const g = GCal.status();
  if (!g.configured) return `<p class="muted">${esc(t('Google Calendar is not set up in this copy of Yliop yet.'))}</p>`;
  if (!g.connected) return `<p class="muted">${esc(t('Your Yliop plans appear in Google Calendar, and your Google events appear in Yliop. Changes on either side are copied to the other.'))}</p><button class="btn pri" data-gc-connect>${esc(t('Connect Google Calendar'))}</button><p class="small" id="gc-msg" role="status">${esc(GCal.lastError())}</p>`;
  const list = g.accounts || [], many = list.length > 1, main = GCal.mainAcct();
  // One block per Google account: its calendar, what is copied, and its colour in Yliop.
  const block = (a, i) => {
    const o = GCal.opts(a.email);
    return `<div class="gc-acct" data-gc-acct="${i}" style="border-left:4px solid ${esc(o.color)};padding:6px 0 6px 12px;margin:12px 0">
      <p style="margin:0 0 6px"><b>${esc(a.email || t('Google account'))}</b>${many && a.email === main ? ` <span class="pill">${esc(t('New plans go here'))}</span>` : ''}</p>
      <label class="f">${esc(t('Calendar'))}<select class="i" data-gc-cal><option value="${esc(o.calendar)}">${esc(o.calendar === 'primary' ? t('Main calendar') : o.calendar)}</option></select></label>
      <label class="choice" style="margin-top:10px"><input type="checkbox" data-gc-push ${o.push ? 'checked' : ''}>${esc(t('Send my Yliop plans to Google Calendar'))}</label>
      <label class="choice" style="margin-top:8px"><input type="checkbox" data-gc-pull ${o.pull ? 'checked' : ''}>${esc(t('Bring Google Calendar events into Yliop'))}</label>
      ${many ? `<label class="f" style="margin-top:8px">${esc(t('Colour of its events'))}<input class="i" type="color" data-gc-color value="${esc(o.color)}" style="max-width:90px;padding:2px"></label>` : ''}
      ${a.files ? '' : `<p class="small">${esc(t('To send attachments to Google Calendar, connect again once.'))} <button class="btn ghost" data-gc-connect>${esc(t('Connect again'))}</button></p>`}
      <div class="row">${many && a.email !== main ? `<button class="btn ghost" data-gc-main>${esc(t('Send new plans here'))}</button>` : ''}<button class="btn ghost danger" data-gc-off>${esc(t('Disconnect'))}</button></div>
    </div>`;
  };
  return `<p class="small muted">${esc(t('Events from every connected account show in Yliop together, each in its own colour. When you add a plan you can choose the account.'))}</p>
    ${list.map(block).join('')}
    <p class="small muted" id="gc-msg" role="status">${esc(GCal.lastError() ? t('Sync problem: {e}', { e: GCal.lastError() }) : GCal.busy() ? t('Syncing…') : GCal.lastSync() ? t('Last synced at {t}', { t: GCal.lastSync() }) : '')}</p>
    <div class="row"><button class="btn" data-gc-sync>${U.icon('sync')}${esc(t('Sync now'))}</button><button class="btn" data-gc-connect>${U.icon('plus')}${esc(t('Add another Google account'))}</button></div>`;
}
function bindGcal(el) {
  const card = el.querySelector('#gcal-card'); if (!card) return;
  const msg = () => card.querySelector('#gc-msg');
  card.querySelectorAll('[data-gc-connect]').forEach(c => c.onclick = async () => { msg().textContent = t('Finish signing in in your web browser…'); try { await GCal.connect(); App.render(); } catch (e) { msg().textContent = e.message; } });
  const s = card.querySelector('[data-gc-sync]'); if (s) s.onclick = () => { msg().textContent = t('Syncing…'); GCal.syncNow().then(() => App.render()); };
  const list = GCal.status().accounts || [];
  card.querySelectorAll('[data-gc-acct]').forEach(box => {
    const a = list[+box.dataset.gcAcct]; if (!a) return;
    const set = (patch) => GCal.setOpts(a.email, patch);
    const off = box.querySelector('[data-gc-off]');
    if (off) off.onclick = async () => { if (await U.ask(t('Disconnect {e}?', { e: a.email || 'Google' }), t('Your plans stay in Yliop and your events stay in Google. They just stop being copied.'), t('Disconnect'))) { await GCal.disconnect(a.email); App.render(); } };
    const mainBtn = box.querySelector('[data-gc-main]'); if (mainBtn) mainBtn.onclick = () => { GCal.setMain(a.email); App.render(); };
    const p1 = box.querySelector('[data-gc-push]'); if (p1) p1.onchange = () => set({ push: p1.checked });
    const p2 = box.querySelector('[data-gc-pull]'); if (p2) p2.onchange = () => set({ pull: p2.checked });
    const col = box.querySelector('[data-gc-color]'); if (col) col.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(col.value)) { set({ color: col.value }); App.render(); } };
    const sel = box.querySelector('[data-gc-cal]');
    if (sel) {
      GCal.calendars(a.email).then(cals => {
        if (!document.body.contains(sel)) return;
        const cur = GCal.opts(a.email).calendar;
        sel.innerHTML = cals.map(cal => `<option value="${U.esc(cal.primary ? 'primary' : cal.id)}" ${(cal.primary ? 'primary' : cal.id) === cur ? 'selected' : ''}>${U.esc(cal.name)}${cal.primary ? ' (' + U.esc(t('Main calendar')) + ')' : ''}</option>`).join('');
      }).catch(() => {});
      sel.onchange = () => { set({ calendar: sel.value }); GCal.syncNow(); };
    }
  });
}

function updText() {
  const u = Updates.get();
  return ({ checking: t('Checking…'), latest: t('You have the latest version.'), downloading: t('Downloading version {v}… {p}%', { v: u.version || '', p: u.percent || 0 }), ready: t('Yliop {v} is ready. It installs by itself when you close Yliop.', { v: u.version }), manual: t('Yliop {v} is available.', { v: u.version }), error: t('Could not check for updates: {e}', { e: u.message || '' }), pending: t('A new version is being prepared. Try again in a few minutes.'), offline: t('No internet connection. Yliop will check again later.'), dev: t('Updates work in the installed app, not in development mode.') }[u.state]) || t('Yliop checks for updates when it starts.');
}

// ---------- WELCOME GUIDE ----------
V.guide = {
  title: () => t('Welcome guide'),
  sub: () => t('How to open it, how to save a copy, and two ways to use it'),
  render(el) {
    const { esc } = U;
    const mac = navigator.platform.toLowerCase().includes('mac');
    const k = mac ? '⌘' : 'Ctrl';
    el.innerHTML = `<div class="cols"><div class="stack">
      ${U.WEB ? `<div class="card tape" style="--c:var(--sun)"><h2>${esc(t('Yliop on your phone'))}</h2><ol class="guide-steps">
        <li><div><b>${esc(t('Put it on the home screen'))}</b><p>${esc(t('Android (Chrome): menu ⋮ › Install app (or Add to home screen). iPhone (Safari): Share › Add to Home Screen. It then opens like an app.'))}</p></div></li>
        <li><div><b>${esc(t('Same diary as your PC'))}</b><p>${esc(t('Sign in under People & sharing with the same account as on your PC. Everything syncs both ways: plans, expenses, payments, lists, menus and settings.'))}</p></div></li>
        <li><div><b>${esc(t('Updates by itself'))}</b><p>${esc(t('Every time Yliop on your PC gets better, the phone version updates too. Nothing to install.'))}</p></div></li></ol></div>` : ''}
      <div class="card tape${U.WEB ? ' pc-only' : ''}" style="--c:var(--sun)"><h2>${esc(t('Opening Yliop'))}</h2><ol class="guide-steps">
        <li><div><b>${esc(t('Install once'))}</b><p>${esc(mac ? t('Open the .dmg file and drag Yliop into Applications. The first time, right-click it and choose Open.') : t('Run the Yliop Setup file. It adds Yliop to the Start menu and the desktop.'))}</p></div></li>
        <li><div><b>${esc(t('Open it every day'))}</b><p>${esc(mac ? t('Find Yliop in Launchpad or Applications. Keep it in the Dock.') : t('Click Yliop on the desktop or in the Start menu. Right-click it in the taskbar and pin it.'))}</p></div></li>
        <li><div><b>${esc(t('It starts on Today'))}</b><p>${esc(t('Your plans, habits, routine and menu for the day, all on one page. The tabs on the left take you everywhere else in one click.'))}</p></div></li></ol></div>
      <div class="card"><h2>${esc(t('Saving a copy'))}</h2><ol class="guide-steps">
        <li><div><b>${esc(t('Saving is automatic'))}</b><p>${esc(t('Everything is saved on your computer as you type. There is no Save button to forget.'))}</p></div></li>
        <li><div><b>${esc(t('Daily backups'))}</b><p>${esc(t('Yliop keeps a copy of each of the last 14 days. Settings › Automatic backups opens the folder.'))}</p></div></li>
        <li><div><b>${esc(t('Your own copy'))}</b><p>${esc(t('Settings › Save a copy writes your whole diary to one file. Open it on another computer with Settings › Open a copy.'))}</p></div></li>
        <li><div><b>${esc(t('In the cloud'))}</b><p>${esc(t('Sign in under People & sharing and your diary also syncs between your computers.'))}</p></div></li></ol></div></div>
      <div class="stack">
      <div class="card tape" style="--c:var(--teal)"><h2>${esc(t('Two ways to use it'))}</h2>
        <h3>${U.icon('type')} ${esc(t('With the keyboard'))}</h3>
        <ul class="checks"><li><span class="t"><kbd>${k}</kbd> + <kbd>1</kbd>…<kbd>9</kbd> ${esc(t('jump between sections'))}</span></li>
          <li><span class="t"><kbd>${k}</kbd> + <kbd>N</kbd> ${esc(t('new plan'))}</span></li>
          <li><span class="t"><kbd>${k}</kbd> + <kbd>F</kbd> ${esc(t('search the whole diary'))}</span></li>
          <li><span class="t"><kbd>Enter</kbd> ${esc(t('adds the item you typed; click any item to change it'))}</span></li>
          <li><span class="t">${esc(t('Quick add understands times: “18:30 Dentist”'))}</span></li></ul>
        <h3 style="margin-top:14px">${U.icon('pen')} ${esc(t('With a pen or your finger'))}</h3>
        <ul class="checks"><li><span class="t">${esc(t('Settings › How you write › Pen makes every button and tick box bigger.'))}</span></li>
          <li><span class="t">${esc(t('Notes opens as a lined page you can write on, with pressure-sensitive ink.'))}</span></li>
          <li><span class="t">${esc(t('Decorate pages with stickers and drag them where you like.'))}</span></li></ul></div>
      <div class="card"><h2>${esc(t('Make it yours'))}</h2><p class="muted">${esc(t('Turn off the sections you don\'t need in Settings — their data stays safe in the background. Your name, currency and categories are filled in everywhere: on stickers, print sheets and the expenses.'))}</p>
        <a class="btn pri" href="#settings">${esc(t('Open settings'))}</a></div></div></div>`;
  }
};

// ---------- FIRST-RUN SETUP ----------
let setupStep = 0;
window.renderSetup = function renderSetup(el) {
  const { esc, icon } = U;
  const s = Store.settings();
  const steps = [
    () => `<h2>${esc(t('Welcome to Yliop'))}</h2><p class="muted">${esc(t('Plans, routines, expenses, menus and lists — all in one place. Four quick questions and you are ready.'))}</p>
      <label class="f">${esc(t('Language'))}<select class="i" id="w-lang">${I18N.LANGS.map(l => `<option value="${l.id}" ${s.lang === l.id ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}</select></label>
      <label class="f">${esc(t('What should we call you?'))}<input class="i" id="w-name" maxlength="60" value="${esc(s.name)}" placeholder="${esc(t('Your name'))}"></label>`,
    () => `<h2>${esc(t('Money'))}</h2><p class="muted">${esc(t('Your currency and categories appear in every expense, total and chart.'))}</p>
      <label class="f">${esc(t('Currency'))}<select class="i" id="w-cur">${currencyOptions(s.currency)}</select></label>
      <label class="f">${esc(t('Categories (one per line)'))}<textarea class="i" id="w-cats" rows="8">${esc(s.categories.join('\n'))}</textarea></label>`,
    () => `<h2>${esc(t('Your sections'))}</h2><p class="muted">${esc(t('Keep what suits you. The rest stays in the background.'))}</p>
      <div class="choice-grid">${D.SECTIONS.filter(x => !x.fixed).map(x => `<label class="choice"><input type="checkbox" data-sec="${x.id}" ${s.sections[x.id] !== false ? 'checked' : ''}>${esc(t(x.label))}</label>`).join('')}</div>`,
    () => `<h2>${esc(t('Keyboard or pen?'))}</h2><p class="muted">${esc(t('You can change this any time.'))}</p>
      <div class="choice-grid"><label class="choice"><input type="radio" name="w-mode" value="keyboard" ${s.mode !== 'pen' ? 'checked' : ''}>${icon('type')} ${esc(t('Keyboard and mouse'))}</label><label class="choice"><input type="radio" name="w-mode" value="pen" ${s.mode === 'pen' ? 'checked' : ''}>${icon('pen')} ${esc(t('Pen or touch screen'))}</label></div>
      <label class="f" style="margin-top:12px">${esc(t('Text size'))}</label>
      <div class="choice-grid">${[['normal', t('Normal')], ['large', t('Large')], ['xlarge', t('Extra large')]].map(([k, l]) => `<label class="choice"><input type="radio" name="w-size" value="${k}" ${(s.size || 'normal') === k ? 'checked' : ''}><span style="font-size:${k === 'normal' ? 17 : k === 'large' ? 20 : 23}px">${esc(l)}</span></label>`).join('')}</div>
      <label class="f" style="margin-top:12px">${esc(t('Pick a colour'))}</label><div class="row">${D.COLORS.map(c => `<button type="button" class="swatch ${s.accent === c ? 'on' : ''}" style="background:${c}" data-acc="${c}"></button>`).join('')}</div>`
  ];
  el.innerHTML = `<div class="wizard card"><div class="steps">${steps.map((_, i) => `<i class="${i <= setupStep ? 'on' : ''}"></i>`).join('')}</div>
    <div class="stack">${steps[setupStep]()}</div>
    ${U.WEB && !setupStep ? `<div class="cloud-first"><p>${esc(t('Already use Yliop on your PC?'))}</p><button class="btn pri" data-cloud>${icon('sync')}${esc(t('Sign in and bring my diary'))}</button></div>` : ''}
    <div class="row" style="margin-top:18px">${setupStep ? `<button class="btn" data-back>${esc(t('Back'))}</button>` : ''}<span class="sp"></span><button class="btn pri" data-next>${esc(setupStep === steps.length - 1 ? t('Start my diary') : t('Next'))}</button></div></div>`;
  const collect = () => {
    if (setupStep === 0) { const l = el.querySelector('#w-lang').value; Store.settings().name = el.querySelector('#w-name').value.trim(); if (l !== s.lang) { const oldDefault = D.CATEGORIES.map(c => t(c)).join('|'); I18N.lang = l; s.lang = l; if (s.categories.join('|') === oldDefault) s.categories = D.CATEGORIES.map(c => t(c)); } }
    if (setupStep === 1) { s.currency = el.querySelector('#w-cur').value; const c = el.querySelector('#w-cats').value.split('\n').map(x => x.trim()).filter(Boolean); s.categories = c.length ? [...new Set(c)] : [t('Other')]; }
    if (setupStep === 2) el.querySelectorAll('[data-sec]').forEach(c => { s.sections[c.dataset.sec] = c.checked; });
    if (setupStep === 3) { const m = el.querySelector('input[name=w-mode]:checked'); s.mode = m ? m.value : 'keyboard'; const z = el.querySelector('input[name=w-size]:checked'); s.size = z ? z.value : 'normal'; }
  };
  el.querySelector('#w-lang') && (el.querySelector('#w-lang').onchange = () => { collect(); Store.setSettings({}); });
  el.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { collect(); Store.setSettings({ accent: b.dataset.acc }); });
  el.querySelectorAll('input[name=w-size]').forEach(r => r.onchange = () => { collect(); Store.setSettings({}); });
  const back = el.querySelector('[data-back]'); if (back) back.onclick = () => { collect(); setupStep--; Store.setSettings({}); };
  const cf = el.querySelector('[data-cloud]');
  if (cf) cf.onclick = () => { collect(); setupStep = 0; Store.setSettings({ setupDone: true, cloudFirst: true }); location.hash = 'people'; };
  el.querySelector('[data-next]').onclick = () => {
    collect();
    if (setupStep < steps.length - 1) { setupStep++; Store.setSettings({}); return; }
    setupStep = 0;
    if (!Q.wallets().length) Store.create('wallet', t('My expenses'), { budget: 0, entries: [], order: 0 });
    Store.setSettings({ setupDone: true });
    location.hash = 'guide';
  };
};
