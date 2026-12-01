// Desktop widget page. It shows the list Yliop sends (the most urgent item big on top, with a live
// countdown), a clock, and opens Yliop when something is clicked.
'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const ICON = { pay: '€', plan: '◷', task: '✓' };
  let feed = null;

  // When something happens, relative to now: big number + unit for the hero, short text for rows.
  function until(r) {
    const L = feed.labels || {};
    if (r.urgent) return { big: '!', unit: L.overdue || 'to pay', short: L.overdue || 'to pay' };
    if (!r.at) return { big: '', unit: '', short: r.when || '' };
    const now = new Date();
    if (r.allDay) {
      const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const [y, m, d] = r.at.slice(0, 10).split('-').map(Number);
      const days = Math.round((new Date(y, m - 1, d) - d0) / 864e5);
      if (days <= 0) return { big: L.today || 'Today', unit: '', short: L.today || 'Today' };
      if (days === 1) return { big: '1', unit: L.day || 'day', short: L.tomorrow || 'Tomorrow' };
      return { big: String(days), unit: L.days || 'days', short: (L.inX || 'in {x}').replace('{x}', days + ' ' + (L.daysShort || 'd')) };
    }
    const [dp, tp] = r.at.split('T'); const [y, m, d] = dp.split('-').map(Number); const [hh, mm] = tp.split(':').map(Number);
    const mins = Math.round((new Date(y, m - 1, d, hh, mm) - now) / 6e4);
    if (mins <= 0) return { big: L.now || 'Now', unit: '', short: L.now || 'Now' };
    if (mins < 60) return { big: String(mins), unit: 'min', short: (L.inX || 'in {x}').replace('{x}', mins + ' min') };
    if (mins < 24 * 60) { const h = Math.floor(mins / 60), mi = mins % 60; return { big: `${h}:${pad(mi)}`, unit: L.hours || 'hours', short: (L.inX || 'in {x}').replace('{x}', `${h}h${pad(mi)}`) }; }
    const days = Math.ceil(mins / 1440);
    return { big: String(days), unit: L.days || 'days', short: (L.inX || 'in {x}').replace('{x}', days + ' ' + (L.daysShort || 'd')) };
  }

  function tick() {
    const now = new Date();
    $('#wg-time').innerHTML = `${pad(now.getHours())}<i>:</i>${pad(now.getMinutes())}`;
    try { $('#wg-date').textContent = new Intl.DateTimeFormat((feed && feed.lang) || undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(now).replace(/\./g, '').replace(/ de /g, ' '); } catch { $('#wg-date').textContent = ''; }
  }

  function render() {
    if (!feed) return;
    if (feed.locked) { // Yliop is locked: show nothing of the diary
      document.documentElement.dataset.theme = feed.wtheme || document.documentElement.dataset.theme || 'neon';
      $('#wg-hero').hidden = false; $('#wg-hero').className = 'hero'; delete $('#wg-hero').dataset.i;
      $('#wg-hero').innerHTML = `<span class="k">🔒</span><span class="t">${esc((feed.labels || {}).locked || 'Yliop')}</span>`;
      $('#wg-list').innerHTML = ''; $('#wg-empty').hidden = true; $('#wg-foot').textContent = ''; tick(); return;
    }
    const L = feed.labels || {};
    document.documentElement.lang = feed.lang || 'en';
    document.documentElement.dataset.theme = feed.wtheme || 'neon';
    $('#wg-title').textContent = (L.title || 'Coming up').toUpperCase();
    $('#wg-open').title = L.open || 'Open Yliop'; $('#wg-hide').title = L.hide || 'Hide';
    const rows = feed.rows || [];
    const [top, ...rest] = rows;
    const hero = $('#wg-hero');
    if (top) {
      const u = until(top);
      hero.hidden = false; hero.className = 'hero' + (top.urgent ? ' urgent' : ''); hero.dataset.i = '0';
      hero.innerHTML = `<span class="k">${esc(top.urgent ? (L.overdue || 'To pay') : (L.next || 'Next'))}</span>
        <span class="t">${esc(top.title)}</span>
        ${top.action ? `<button class="pay" data-pay="0">${esc(L.paid || 'Paid')}</button>` : `<span class="cd"><b>${esc(u.big)}</b><small>${esc(u.unit)}</small></span>`}
        <span class="s">${esc(top.sub || top.when || '')}</span>`;
    } else hero.hidden = true;
    $('#wg-list').innerHTML = rest.map((r, j) => { const i = j + 1, u = until(r); return `<li class="r ${esc(r.kind)} ${r.urgent ? 'urgent' : ''}" data-i="${i}" tabindex="0">
      <span class="ic">${ICON[r.kind] || '•'}</span>
      <span class="tx"><b>${esc(r.title)}</b><small>${esc(r.sub || '')}</small></span>
      ${r.action ? `<button class="pay" data-pay="${i}">${esc(L.paid || 'Paid')}</button>` : `<span class="when">${esc(r.when)}<em>${esc(u.short !== r.when ? u.short : '')}</em></span>`}</li>`; }).join('');
    $('#wg-empty').hidden = !!rows.length; $('#wg-empty').textContent = L.empty || 'Nothing coming up.';
    $('#wg-foot').textContent = (L.synced || 'Synced') + ' ' + (feed.updated || '');
    tick();
  }

  document.addEventListener('click', (e) => {
    if (!feed) return;
    const p = e.target.closest('[data-pay]');
    if (p) { const r = feed.rows[Number(p.dataset.pay)]; window.ywidget.open(r.hash || 'today', r.action); return; }
    if (feed.locked) { window.ywidget.open('today', null); return; }
    const el = e.target.closest('[data-i]');
    if (el) { const r = feed.rows[Number(el.dataset.i)]; if (r) window.ywidget.open(r.hash || 'today', null); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('li.r')) e.target.click(); });
  $('#wg-open').onclick = () => window.ywidget.open('today', null);
  $('#wg-hide').onclick = () => window.ywidget.hide();
  window.ywidget.onFeed((f) => { feed = f; render(); });
  window.ywidget.ready().then((f) => { if (f) { feed = f; render(); } });
  // A slight 3D tilt towards the mouse (not with "reduce motion").
  const wg = $('#wg'), still = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('mousemove', (e) => {
    if (still.matches) return;
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    wg.style.setProperty('--ry', (x * 5).toFixed(2) + 'deg'); wg.style.setProperty('--rx', (-y * 4).toFixed(2) + 'deg');
    wg.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(1) + '%'); wg.style.setProperty('--my', ((y + 0.5) * 100).toFixed(1) + '%');
  });
  document.addEventListener('mouseleave', () => { wg.style.setProperty('--rx', '0deg'); wg.style.setProperty('--ry', '0deg'); });
  tick();
  setInterval(tick, 1000);
  setInterval(render, 30 * 1000); // countdowns move on
})();
