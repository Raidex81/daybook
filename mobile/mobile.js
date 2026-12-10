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
  // ---------- pull down at the top to refresh (like other apps) ----------
  const view = () => document.getElementById('view');
  const blocked = () => !ready() || !Store.settings().setupDone || document.body.classList.contains('typing') ||
    !document.getElementById('modal').hidden || document.getElementById('app').classList.contains('nav-open') ||
    document.documentElement.classList.contains('locked') || !!document.querySelector('.lock-screen:not([hidden])');
  const ptr = document.createElement('div');
  ptr.className = 'ptr'; ptr.setAttribute('role', 'status'); ptr.setAttribute('aria-live', 'polite');
  ptr.innerHTML = '<span class="ptr-ic"></span><span class="ptr-tx"></span>';
  document.body.appendChild(ptr);
  const PULL = 72, MAX = 120;
  let refreshing = false;
  function showPull(d, armed) {
    ptr.style.setProperty('--d', Math.min(d, MAX) + 'px');
    ptr.style.setProperty('--r', Math.round(Math.min(d, MAX) * 3) + 'deg');
    ptr.classList.toggle('armed', armed); ptr.classList.add('on');
    if (!ptr.firstChild.innerHTML) ptr.firstChild.innerHTML = U.icon('sync');
    ptr.lastChild.textContent = t(armed ? 'Release to refresh' : 'Pull to refresh');
  }
  function hidePull() { ptr.classList.remove('on', 'armed', 'busy'); ptr.style.removeProperty('--d'); }
  const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, ms))]);
  async function refresh() {
    if (refreshing) return; refreshing = true;
    ptr.classList.add('busy'); ptr.classList.remove('armed'); ptr.lastChild.textContent = t('Refreshing…');
    try { if (navigator.vibrate) navigator.vibrate(12); } catch {}
    const jobs = [];
    if (window.Cloud && Cloud.user && Cloud.user() && Cloud.syncNow) jobs.push(Cloud.syncNow());
    if (window.GCal && GCal.status && GCal.status().connected && GCal.syncNow) jobs.push(GCal.syncNow());
    if (window.Mail && Mail.load) jobs.push(Mail.load(true));
    await withTimeout(Promise.all(jobs.map(j => Promise.resolve(j).catch(() => {}))), 12000);
    try { if (window.App && App.render) App.render(); } catch {}
    refreshing = false; hidePull();
    U.toast(navigator.onLine === false ? t('No internet connection.') : t('Up to date'));
  }

  // ---------- swipe left / right to move between the main sections ----------
  const ORDER = TABS.map(([id]) => id);
  const noSwipe = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.matches && n.matches('input, textarea, select, button.hdot, [contenteditable=true], canvas, .page, .sheet-wrap, .tray, .no-swipe, .modal, .side')) return true;
      if (n.scrollWidth > n.clientWidth + 4) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
    }
    return false;
  };
  function go(dir) {
    const i = ORDER.indexOf(cur()); if (i < 0) return;
    const j = i + dir; if (j < 0 || j >= ORDER.length) return false;
    const v = view();
    v.classList.remove('sw-in-l', 'sw-in-r'); void v.offsetWidth;
    location.hash = '#' + ORDER[j];
    v.classList.add(dir > 0 ? 'sw-in-r' : 'sw-in-l');
    setTimeout(() => v.classList.remove('sw-in-l', 'sw-in-r'), 320);
    return true;
  }

  // one touch handler for both gestures: it decides after the first few pixels
  let g = null;
  document.addEventListener('touchstart', (e) => {
    if (refreshing || e.touches.length !== 1 || blocked()) { g = null; return; }
    const v = view(); if (!v || !v.contains(e.target)) { g = null; return; }
    const p = e.touches[0];
    g = { x: p.clientX, y: p.clientY, mode: '', top: v.scrollTop <= 0, swipe: ORDER.includes(cur()) && !noSwipe(e.target), dx: 0, dy: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const p = e.touches[0]; g.dx = p.clientX - g.x; g.dy = p.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) return;
      if (g.top && g.dy > 0 && Math.abs(g.dy) > Math.abs(g.dx) * 1.3) g.mode = 'pull';
      else if (g.swipe && Math.abs(g.dx) > Math.abs(g.dy) * 1.6) g.mode = 'swipe';
      else { g = null; return; }
    }
    if (g.mode === 'pull') {
      if (view().scrollTop > 0) { g = null; hidePull(); return; }
      if (e.cancelable) e.preventDefault();
      const d = g.dy * 0.55; showPull(d, d >= PULL);
    } else if (g.mode === 'swipe') {
      if (e.cancelable) e.preventDefault();
      const i = ORDER.indexOf(cur()), edge = (g.dx > 0 && i === 0) || (g.dx < 0 && i === ORDER.length - 1);
      const v = view(); v.style.transition = 'none';
      v.style.transform = `translateX(${g.dx * (edge ? 0.15 : 0.45)}px)`; v.style.opacity = String(1 - Math.min(Math.abs(g.dx) / 900, 0.35));
    }
  }, { passive: false });
  function endTouch() {
    if (!g) return;
    const s = g; g = null;
    if (s.mode === 'pull') { if (s.dy * 0.55 >= PULL) refresh(); else hidePull(); }
    else if (s.mode === 'swipe') {
      const v = view(); v.style.transition = 'transform .2s ease, opacity .2s ease'; v.style.transform = ''; v.style.opacity = '';
      setTimeout(() => { v.style.transition = ''; }, 220);
      if (Math.abs(s.dx) > Math.min(110, window.innerWidth * 0.25)) go(s.dx < 0 ? 1 : -1);
    }
  }
  document.addEventListener('touchend', endTouch, { passive: true });
  document.addEventListener('touchcancel', () => { if (g && g.mode === 'pull') hidePull(); if (g && g.mode === 'swipe') { const v = view(); v.style.transform = ''; v.style.opacity = ''; } g = null; }, { passive: true });
  window.YliopGestures = { refresh, go }; // used by the tests
  // The app is not in the foreground: when it comes back, sync straight away.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && window.Cloud && Cloud.user && Cloud.user()) Cloud.syncNow && Cloud.syncNow(); });
})();

// An out-of-date browser engine is the door attackers use most: Chrome fixed its 8th exploited
// zero-day of 2026 in 157.0.8103.50 (CVE-2026-125350), and Android's WebView a critical bug in
// 159.0.8154.58 (CVE-2026-147875). The Android app runs inside the phone's WebView, which Android
// updates on its own (Google Play). Below these versions, a notice asks for the update, once a day.
// The weekly security task raises these numbers when new exploited bugs are fixed.
(() => {
  const MIN_BROWSER = '157.0.8103.50', MIN_WEBVIEW = '159.0.8154.58';
  const ua = navigator.userAgent, m = ua.match(/Chrome\/(\d+)\.(\d+)\.(\d+)\.(\d+)/);
  if (!m || (/Edg\/|OPR\//.test(ua) && !/; wv\)/.test(ua))) return;
  const webview = /; wv\)|YliopAndroid\//.test(ua);
  const have = m.slice(1).map(Number), need = (webview ? MIN_WEBVIEW : MIN_BROWSER).split('.').map(Number);
  let old = false;
  for (let i = 0; i < 4; i++) if (have[i] !== need[i]) { old = have[i] < need[i]; break; }
  if (!old) return;
  const today = new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem('yl-engine-nag') === today) return; } catch { /* no storage */ }
  const pt = /^pt/i.test(document.documentElement.lang || navigator.language || '');
  const url = 'https://play.google.com/store/apps/details?id=com.google.android.webview';
  setTimeout(() => {
    const box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;z-index:200;left:10px;right:10px;bottom:calc(76px + env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;padding:12px 12px 12px 14px;border-radius:14px;background:var(--card,#fff);color:var(--text,#111);box-shadow:0 8px 30px rgba(0,0,0,.25);border:1px solid var(--line,#ddd);font-size:13px;line-height:1.35';
    const text = document.createElement('span'); text.style.flex = '1';
    text.textContent = webview
      ? (pt ? 'O Android System WebView deste telemóvel está desatualizado e tem falhas de segurança conhecidas. Atualize-o no Google Play.' : "This phone's Android System WebView is out of date and has known security holes. Update it on Google Play.")
      : (pt ? 'Este navegador está desatualizado e tem falhas de segurança que já estão a ser usadas. Atualize-o.' : 'This browser is out of date, with security holes attackers already use. Please update it.');
    box.appendChild(text);
    if (webview) {
      const go = document.createElement('button'); go.type = 'button'; go.className = 'btn primary sm';
      go.textContent = pt ? 'Atualizar' : 'Update';
      go.onclick = () => { try { window.daybook.openExternal(url); } catch { window.open(url, '_blank', 'noopener'); } };
      box.appendChild(go);
    }
    const x = document.createElement('button'); x.type = 'button'; x.className = 'btn ghost sm'; x.textContent = '×';
    x.setAttribute('aria-label', pt ? 'Mais tarde' : 'Later');
    x.onclick = () => { box.remove(); try { localStorage.setItem('yl-engine-nag', today); } catch { /* no storage */ } };
    box.appendChild(x);
    document.body.appendChild(box);
  }, 4000);
})();
