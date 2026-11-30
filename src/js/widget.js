// Desktop widget page. It only shows the list Yliop sends; clicking a row opens Yliop there.
'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let feed = null;
  function render() {
    if (!feed) return;
    const L = feed.labels || {};
    document.documentElement.lang = feed.lang || 'en';
    document.documentElement.dataset.theme = feed.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.style.setProperty('--acc', feed.accent || '#2f6fed');
    $('#wg-title').textContent = L.title || 'Yliop';
    $('#wg-open').title = L.open || 'Open Yliop'; $('#wg-hide').title = L.hide || 'Hide';
    const rows = feed.rows || [];
    $('#wg-list').innerHTML = rows.map((r, i) => `<li class="r ${esc(r.kind)} ${r.urgent ? 'urgent' : ''}" data-i="${i}" tabindex="0">
      <span class="ic">${r.kind === 'pay' ? '€' : r.kind === 'plan' ? '◷' : '✓'}</span>
      <span class="tx"><b>${esc(r.title)}</b><small>${esc(r.sub || '')}</small></span>
      <span class="when">${esc(r.when)}</span>
      ${r.action ? `<button class="pay" data-pay="${i}">${esc(L.paid || 'Paid')}</button>` : ''}</li>`).join('');
    $('#wg-empty').hidden = !!rows.length; $('#wg-empty').textContent = L.empty || 'Nothing coming up.';
    $('#wg-foot').textContent = feed.updated ? (L.updated || '') + ' ' + feed.updated : '';
  }
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pay]');
    if (p) { const r = feed.rows[Number(p.dataset.pay)]; window.ywidget.open(r.hash || 'today', r.action); return; }
    const li = e.target.closest('li.r');
    if (li) { const r = feed.rows[Number(li.dataset.i)]; window.ywidget.open(r.hash || 'today', null); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('li.r')) e.target.click(); });
  $('#wg-open').onclick = () => window.ywidget.open('today', null);
  $('#wg-hide').onclick = () => window.ywidget.hide();
  window.ywidget.onFeed((f) => { feed = f; render(); });
  window.ywidget.ready().then((f) => { if (f) { feed = f; render(); } });
})();
