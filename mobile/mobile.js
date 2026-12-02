// Yliop on the phone: bottom tab bar (the side menu opens from "More"), and a few phone touches.
'use strict';
(() => {
  if (/YliopAndroid\/1\b/.test(navigator.userAgent)) document.documentElement.classList.add('android-v1');
  const TABS = [['today', 'home', 'Today'], ['plans', 'calendar', 'Plans'], ['money', 'wallet', 'Expenses'], ['lists', 'list', 'Lists']];
  const bar = document.createElement('nav');
  bar.className = 'mtabs'; bar.setAttribute('aria-label', 'Yliop');
  document.body.appendChild(bar);
  const cur = () => (location.hash || '#today').slice(1).split(/[?&]/)[0] || 'today';
  const ready = () => { try { return !!(window.Store && Store.settings()); } catch { return false; } };
  function draw() {
    const on = ready() && Store.settings().setupDone;
    bar.hidden = !on;
    if (!on) return;
    const c = cur(), main = TABS.some(([id]) => id === c);
    bar.innerHTML = TABS.map(([id, ic, label]) => `<a href="#${id}" class="${c === id ? 'on' : ''}">${U.icon(ic)}<span>${U.esc(t(label))}</span></a>`).join('') +
      `<a href="#" data-more class="${main ? '' : 'on'}">${U.icon('menu')}<span>${U.esc(t('More'))}</span></a>`;
    bar.querySelector('[data-more]').onclick = (e) => { e.preventDefault(); document.getElementById('app').classList.toggle('nav-open'); };
  }
  window.addEventListener('hashchange', () => { document.getElementById('app').classList.remove('nav-open'); draw(); });
  const wait = setInterval(() => { if (ready()) { clearInterval(wait); Store.on(() => draw()); draw(); } }, 100);
  // While typing (keyboard open) hide the bar, and keep the field being typed in visible.
  const isField = (el) => el && (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=true]'));
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target)) return;
    document.body.classList.add('typing');
    setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch {} }, 300);
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('typing'); }, 120));
  // The app is not in the foreground: when it comes back, sync straight away.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && window.Cloud && Cloud.user && Cloud.user()) Cloud.syncNow && Cloud.syncNow(); });
})();
