// Small helpers shared by every view.
'use strict';
window.U = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const weekStart = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); };
  // Day and month names follow the chosen language (Monday first).
  const MON = new Date(2024, 0, 1); // a Monday
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const dowNames = (style) => Array.from({ length: 7 }, (_, i) => cap(addDays(MON, i).toLocaleDateString(I18N.locale(), { weekday: style }).replace('.', '')));
  const dow = () => dowNames('short');        // ['Mon', ...] in the current language
  const dowLong = () => dowNames('long');
  const monthName = (m, style = 'long') => cap(new Date(2024, m, 1).toLocaleDateString(I18N.locale(), { month: style }));
  const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString(I18N.locale(), opts);
  const money = (n, cur) => {
    const c = cur || (window.Store && Store.settings().currency) || 'EUR';
    try { return new Intl.NumberFormat(I18N.locale(), { style: 'currency', currency: c }).format(n || 0); }
    catch { return (Math.round((n || 0) * 100) / 100).toFixed(2) + ' ' + c; }
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // Icons: tiny inline SVG set, drawn in one stroke style.
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    share: '<circle cx="8" cy="9" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5M14 14.5c2.8-.6 5.6.9 6.5 4.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    finger: '<path d="M7.5 10.5a4.5 4.5 0 0 1 9 0v2a10 10 0 0 1-1.2 4.8"/><path d="M12 10.5v3a7 7 0 0 1-2.3 5.2"/><path d="M4.6 8.4A8 8 0 0 1 20 10.5v1.5"/><path d="M4 12.5v.5a12 12 0 0 1-.6 3.5"/><path d="M10 14.8a9 9 0 0 1-3.6 4.7"/><path d="M16.8 19.5c.4-1 .7-2.1.9-3.2"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    pdf: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 14h6M9 17h4"/>',
    down: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
    left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
    cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    pen: '<path d="M3 21c3-1 5-2 7-4L20 7l-3-3L7 14c-2 2-3 4-4 7z"/>',
    type: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    eraser: '<path d="m4 15 9-9 7 7-6 6H8zM10 19h10"/>',
    undo: '<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    clip: '<path d="M20 11.5 12.4 19a5 5 0 0 1-7.1-7.1l8-8a3.4 3.4 0 0 1 4.8 4.8l-8 8a1.7 1.7 0 0 1-2.4-2.4L15 7"/>',
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    note: '<path d="M5 3h10l4 4v14H5z"/><path d="M9 11h6M9 15h6M9 7h3"/>',
    wallet: '<path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11v3"/><circle cx="16" cy="13.5" r="1.3"/>',
    utensils: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10"/><path d="M17 21V3c-2.5 1.5-3.5 4-3.5 8h3.5"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    checklist: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="m8 9 1.5 1.5L12 8M8 15l1.5 1.5L12 14M14.5 9H17M14.5 15H17"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    table: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M3.5 15h17M9.5 4v16"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    heart: '<path d="M12 20s-7.5-4.6-9.3-9.2C1.4 7.3 3.7 4 7.1 4c2 0 3.5 1.1 4.9 3 1.4-1.9 2.9-3 4.9-3 3.4 0 5.7 3.3 4.4 6.8C19.5 15.4 12 20 12 20z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/><path d="m15 9 5-5M17 4h3v3"/>',
    chart: '<path d="M4 20V11M9.3 20V7M14.6 20v-6M20 20V4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  // ---- toast with optional undo ----
  let toastTimer;
  function toast(msg, action) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
    el.hidden = false;
    if (action) el.querySelector('button').onclick = () => { el.hidden = true; action.run(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 2800);
  }

  // ---- modal ----
  let onClose = null;
  function modal(html, bind) {
    const m = $('#modal'), card = $('#modal-card');
    card.innerHTML = html;
    m.hidden = false;
    const first = card.querySelector('input,select,textarea,button');
    if (first) setTimeout(() => first.focus(), 30);
    onClose = null;
    if (bind) onClose = bind(card) || null;
    return card;
  }
  function closeModal() { $('#modal').hidden = true; $('#modal-card').innerHTML = ''; if (typeof onClose === 'function') onClose(); onClose = null; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  document.addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

  // Confirm in-page (window.confirm is avoided on purpose).
  function ask(title, text, okLabel) {
    return new Promise((resolve) => {
      modal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row end"><button class="btn" data-no>${esc(t('Cancel'))}</button><button class="btn pri" data-yes>${esc(okLabel || t('Delete'))}</button></div>`, (c) => {
        c.querySelector('[data-no]').onclick = () => { closeModal(); resolve(false); };
        c.querySelector('[data-yes]').onclick = () => { closeModal(); resolve(true); };
      });
    });
  }

  const b64 = (str) => btoa(unescape(encodeURIComponent(str)));
  // Portuguese and Czech Excel expect ";" between columns and "," for decimals.
  const csvCell = (v, comma) => { let s = typeof v === 'number' ? (comma ? String(v).replace('.', ',') : String(v)) : String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = (rows) => { const comma = I18N.lang !== 'en'; return '﻿' + rows.map(r => r.map(c => csvCell(c, comma)).join(comma ? ';' : ',')).join('\r\n'); };

  // true in the phone / browser version (no PC-only features there)
  const WEB = !!(window.daybook && window.daybook.web);
  return { WEB, $, $$, esc, uid, pad, iso, parse, addDays, weekStart, dow, dowLong, monthName, cap, fmtDate, money, debounce, icon, toast, modal, closeModal, ask, b64, toCsv };
})();
