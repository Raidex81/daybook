// Yliop app shell: navigation, routing, theme, search, shortcuts and boot.
'use strict';
(() => {
  const { $, esc } = U;
  let current = 'today', pendingRemote = false;

  const enabled = () => D.SECTIONS.filter(s => s.fixed || Store.settings().sections[s.id] !== false);
  const sectionFor = (it) => ({ plan: 'plans', list: it.data.type === 'checklist' ? 'checklists' : 'lists', routine: 'routines', habit: 'routines', wallet: 'money', menu: 'menu', recipe: 'food', note: 'notes' }[it.kind] || 'today');

  function applyLook() {
    const s = Store.settings();
    const skin = D.SKINS.find(x => x[0] === s.skin && x[0] !== 'classic');
    const dark = skin ? skin[5] : (s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (skin) document.documentElement.dataset.skin = skin[0]; else delete document.documentElement.dataset.skin;
    document.documentElement.dataset.mode = s.mode === 'pen' ? 'pen' : 'keyboard';
    document.documentElement.dataset.size = s.size || 'normal';
    document.documentElement.lang = I18N.lang;
    const a = skin ? skin[2] : (s.accent || '#2f6fed');
    const n = parseInt(a.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    document.documentElement.style.setProperty('--acc', a);
    document.documentElement.style.setProperty('--acc-ink', lum > 0.68 ? '#23263a' : '#ffffff');
  }

  function renderNav() {
    let grp = null, html = '';
    for (const s of enabled()) {
      if (s.grp !== grp) { grp = s.grp; html += `<div class="grp">${esc(t(grp))}</div>`; }
      html += `<a href="#${s.id}" class="${s.id === current ? 'on' : ''}" style="--c:${s.c}" data-tip="${esc(t(s.label))}" aria-label="${esc(t(s.label))}"><span class="tab">${U.icon(s.ic)}</span><span class="lbl">${esc(t(s.label))}</span></a>`;
    }
    $('#nav').innerHTML = html;
    renderTopbar();
    const rail = (Store.settings().nav || 'icons') === 'icons';
    $('#app').classList.toggle('rail', rail);
    const tg = $('#rail-toggle');
    tg.innerHTML = U.icon(rail ? 'right' : 'left') + `<span class="lbl">${esc(t('Hide names'))}</span>`;
    tg.dataset.tip = rail ? t('Show names') : t('Hide names');
    tg.setAttribute('aria-label', tg.dataset.tip);
    $('#sync-pill').dataset.tip = $('#sync-text').textContent;
    $('#brand-sub').textContent = t('Your life in one place');
    $('#search').placeholder = t('Search your diary');
    $('#menu-btn').setAttribute('aria-label', t('Menu'));
  }

  // Row of big buttons across the top: the everyday sections, then "More" for the rest.
  const TOP = [['today', 'Today'], ['plans', 'Calendar'], ['lists', 'Tasks'], ['routines', 'Habits'], ['money', 'Expenses'], ['notes', 'Notes'], ['menu', 'Menu'], ['checklists', 'Checklists']];
  function renderTopbar() {
    const on = enabled(); const ids = new Set(on.map(x => x.id));
    const main = TOP.filter(([id]) => ids.has(id));
    const rest = on.filter(x => !TOP.some(([id]) => id === x.id));
    const restOn = rest.some(x => x.id === current);
    $('#topbar').innerHTML = main.map(([id, label]) => { const s = D.SECTIONS.find(x => x.id === id); return `<a href="#${id}" class="tb ${id === current ? 'on' : ''}" style="--c:${s.c}">${U.icon(s.ic)}<span>${esc(t(label))}</span></a>`; }).join('') +
      (rest.length ? `<div class="tb-more"><button type="button" class="tb ${restOn ? 'on' : ''}" id="tb-more" aria-expanded="false">${U.icon('menu')}<span>${esc(t('More'))}</span></button><div class="tb-menu" id="tb-menu" hidden>${rest.map(s => `<a href="#${s.id}" class="${s.id === current ? 'on' : ''}" style="--c:${s.c}">${U.icon(s.ic)}<span>${esc(t(s.label))}</span></a>`).join('')}</div></div>` : '');
    const b = $('#tb-more');
    if (b) b.onclick = (e) => { e.stopPropagation(); const m = $('#tb-menu'); m.hidden = !m.hidden; const r = b.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1; m.style.left = Math.max(8, Math.min(r.left / z, innerWidth / z - 260)) + 'px'; m.style.top = (r.bottom / z) + 'px'; b.setAttribute('aria-expanded', String(!m.hidden)); };
  }
  document.addEventListener('click', (e) => { const m = document.getElementById('tb-menu'); if (m && !m.hidden && !e.target.closest('.tb-more')) m.hidden = true; });

  function render() {
    applyLook();
    const view = $('#view');
    if (!Store.settings().setupDone) {
      $('#side').style.visibility = 'hidden'; $('.search').style.visibility = 'hidden';
      $('#page-title').textContent = 'Yliop'; $('#page-sub').textContent = '';
      renderSetup(view);
      return;
    }
    $('#side').style.visibility = ''; $('.search').style.visibility = '';
    if (!enabled().find(s => s.id === current)) current = 'today';
    renderNav();
    const v = V[current];
    $('#page-title').textContent = v.title();
    if (v.titleIcon) $('#page-title').insertAdjacentHTML('beforeend', v.titleIcon());
    $('#page-sub').textContent = v.sub ? v.sub() : '';
    $('#top-extra').innerHTML = v.top ? v.top() : '';
    const scroll = view.scrollTop;
    try { v.render(view); }
    catch (e) { console.error(e); view.innerHTML = `<div class="empty"><b>${esc(t('Something went wrong on this page.'))}</b>${esc(e.message)}</div>`; }
    view.scrollTop = scroll;
    renderSync();
    renderUpdate();
  }
  window.App = { render };

  function go() {
    const h = location.hash.replace('#', '');
    const prev = current;
    current = V[h] ? h : 'today';
    $('#app').classList.remove('nav-open');
    render();
    if (prev !== current) $('#view').scrollTop = 0;
  }

  function renderSync() {
    const pill = $('#sync-pill'), txt = $('#sync-text');
    const st = Cloud.status();
    // Signed out on a device that was signed in before: show it in red, nothing syncs until sign-in.
    const lost = st === 'signed-out' && !!Store.sync().userId;
    pill.className = 'sync-pill ' + (lost ? 'err' : ({ ok: 'on', syncing: 'busy', error: 'err' }[st] || ''));
    txt.textContent = st === 'off' ? t('On this computer') : lost ? t('Signed out — sign in again') : st === 'signed-out' ? t('Sign in to share') : st === 'syncing' ? t('Syncing…') : st === 'error' ? t('Offline — saved here') : t('Synced');
    pill.title = Cloud.statusMsg();
  }

  // ---------- search ----------
  function search(q) {
    q = q.trim().toLowerCase();
    const box = $('#search-results');
    if (q.length < 2) { box.hidden = true; return; }
    const kinds = { plan: t('Plan'), list: t('List'), routine: t('Routine'), habit: t('Habit'), wallet: t('Wallet'), menu: t('Menu'), recipe: t('Recipe'), note: t('Note page') };
    const hits = [];
    for (const it of Store.all()) {
      const d = it.data || {};
      const hay = [it.title, d.note, d.text, ...(d.rows || []).map(r => r.text), ...(d.steps || []).map(s => s.text || s), ...(d.entries || []).map(e => e.note + ' ' + e.category), ...Object.values(d.days || {}).flatMap(x => [x.lunch, x.dinner])].filter(Boolean).join(' \n ').toLowerCase();
      if (hay.includes(q)) hits.push(it);
      if (hits.length > 30) break;
    }
    for (const r of Recipes.all()) if (r.builtIn && r.name.toLowerCase().includes(q)) hits.push({ id: r.id, kind: 'recipe', title: r.name, data: {}, builtIn: true });
    box.innerHTML = hits.length ? hits.map(h => `<button data-hit="${esc(h.id)}" data-kind="${esc(h.kind)}"><span>${esc(h.title || t('Untitled'))}</span><small>${esc(kinds[h.kind] || '')}${h.data && h.data.date ? ' · ' + esc(U.fmtDate(h.data.date)) : ''}</small></button>`).join('') : `<p class="muted small" style="padding:8px">${esc(t('Nothing found'))}</p>`;
    box.hidden = false;
    box.querySelectorAll('[data-hit]').forEach(b => b.onclick = () => {
      const it = Store.get(b.dataset.hit);
      box.hidden = true; $('#search').value = '';
      if (!it) { foodQuery = b.textContent.trim(); location.hash = 'food'; go(); return; }
      if (it.kind === 'plan') { calSel = it.data.date; calMonth = new Date(U.parse(it.data.date).getFullYear(), U.parse(it.data.date).getMonth(), 1); }
      if (it.kind === 'note') noteDay = it.data.date;
      if (it.kind === 'menu') menuWeek = it.data.weekStart;
      if (it.kind === 'wallet') walletSel = it.id;
      const sec = sectionFor(it);
      if (location.hash === '#' + sec) go(); else location.hash = sec;
    });
  }

  // ---------- global events ----------
  document.addEventListener('click', async (e) => {
    const sh = e.target.closest('[data-share]');
    if (sh) { e.preventDefault(); openShare(sh.dataset.share); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      e.preventDefault();
      const it = Store.get(del.dataset.del); if (!it) return;
      if (!Store.mine(it) && Cloud.user()) {
        if (await U.ask(t('Leave this shared item?'), t('It disappears from your diary. The owner keeps it.'), t('Leave'))) Cloud.leave(it.id).catch(err => U.toast(err.message));
        return;
      }
      const undo = Store.remove(it.id);
      U.toast(t('“{x}” deleted', { x: it.title || t('Item') }), { label: t('Undo'), run: undo });
      return;
    }
    if (!e.target.closest('.search')) $('#search-results').hidden = true;
  });
  $('#rail-toggle').onclick = () => Store.setSettings({ nav: (Store.settings().nav || 'icons') === 'icons' ? 'full' : 'icons' });

  // One floating label for everything with data-tip (sidebar icons, buttons).
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip);
  const showTip = (el) => {
    if (!el || !el.dataset.tip) return;
    if (el.closest('.side') && !$('#app').classList.contains('rail')) return;
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1;
    const inSide = !!el.closest('.side');
    const x = inSide ? r.right / z + 10 : (r.left + r.width / 2) / z - tip.offsetWidth / 2;
    const y = inSide ? (r.top + r.height / 2) / z - tip.offsetHeight / 2 : r.bottom / z + 8;
    tip.style.left = Math.max(6, Math.min(x, innerWidth / z - tip.offsetWidth - 6)) + 'px'; tip.style.top = y + 'px';
  };
  document.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else tip.hidden = true; });
  document.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else tip.hidden = true; });
  document.addEventListener('scroll', () => { tip.hidden = true; }, true);
  $('#menu-btn').onclick = () => $('#app').classList.toggle('nav-open');
  $('#sync-pill').onclick = () => { location.hash = 'people'; };
  $('#search').addEventListener('input', U.debounce((e) => search(e.target.value), 150));
  $('#search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = $('#search-results [data-hit]'); if (b) b.click(); } if (e.key === 'Escape') { e.target.value = ''; $('#search-results').hidden = true; } });

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || !Store.settings().setupDone) return;
    if (/^[1-9]$/.test(e.key)) { const s = enabled()[Number(e.key) - 1]; if (s) { e.preventDefault(); location.hash = s.id; } }
    else if (e.key.toLowerCase() === 'n' && !e.shiftKey) { e.preventDefault(); editPlan(null, current === 'plans' && calSel ? calSel : U.iso()); }
    else if (e.key.toLowerCase() === 'f') { e.preventDefault(); $('#search').focus(); }
  });

  // Re-render on changes, but don't yank the page away while someone is typing.
  const typing = () => { const a = document.activeElement; if (!a || !a.closest) return false; if (a.isContentEditable) return true; return !!a.closest('#view, #modal') && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value !== '' && a.type !== 'checkbox'; };
  let raf = null;
  const schedule = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = null; render(); }); };
  Store.on((what) => {
    if (what === 'remote' && typing()) { pendingRemote = true; return; }
    if (typeof what === 'object' && what && what.kind === 'note' && current === 'notes' && typing()) return;
    schedule();
  });
  document.addEventListener('focusout', () => { if (pendingRemote) setTimeout(() => { if (!typing()) { pendingRemote = false; schedule(); } }, 50); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
  window.addEventListener('hashchange', go);

  // ---------- updates ----------
  let upd = { state: 'idle' };
  function renderUpdate() {
    const bar = $('#update-bar');
    if (bar.dataset.closed === upd.version) { bar.hidden = true; return; }
    const show = upd.state === 'ready' || upd.state === 'manual';
    bar.hidden = !show || !Store.settings().setupDone;
    if (!show) return;
    bar.innerHTML = `${U.icon('sync')}<span>${esc(upd.web ? t('A new version of Yliop is ready.') : upd.state === 'ready' ? t('Yliop {v} is ready. It installs by itself when you close Yliop.', { v: upd.version }) : t('Yliop {v} is available.', { v: upd.version }))}</span><span class="sp"></span>
      <button class="btn pri" data-upd>${esc(upd.web ? t('Update') : upd.state === 'ready' ? t('Restart and update') : t('Download'))}</button><button class="icon-btn" data-upd-x aria-label="${esc(t('Close'))}">×</button>`;
    bar.querySelector('[data-upd]').onclick = () => window.daybook.installUpdate();
    bar.querySelector('[data-upd-x]').onclick = () => { bar.dataset.closed = upd.version; bar.hidden = true; };
  }
  window.Updates = { get: () => upd, check: () => window.daybook.checkUpdate() };
  // When an update has downloaded: a notification once per version; tapping it (or "Update") installs it.
  let notifiedUpd = null, wantInstall = false;
  function updateArrived() {
    if (upd.state !== 'ready') return;
    if (wantInstall) { wantInstall = false; window.daybook.installUpdate(); return; }
    const key = upd.version || 'web';
    if (notifiedUpd === key || !window.daybook.notify) return;
    notifiedUpd = key;
    window.daybook.notify({ title: t('Yliop update ready'), body: upd.web ? t('Tap to update now. It takes a second and your diary stays as it is.') : t('Tap to restart Yliop with the new version ({v}).', { v: upd.version }), hash: 'update' }).catch(() => {});
  }
  // opened from that notification (#update): install as soon as it is ready
  function updateLink() {
    if (location.hash !== '#update') return false;
    history.replaceState(null, '', location.pathname + location.search + '#today');
    if (upd.state === 'ready') window.daybook.installUpdate(); else wantInstall = true;
    return true;
  }
  window.addEventListener('hashchange', updateLink);
  if (window.daybook.onUpdate) window.daybook.onUpdate((st) => { upd = st; renderUpdate(); updateArrived(); if (current === 'settings' && !typing()) schedule(); });

  // Futuristic styles: the home tiles tilt a little towards the mouse.
  let tilted = null;
  document.addEventListener('mousemove', (e) => {
    const tile = e.target.closest ? e.target.closest('.tile') : null;
    if (tilted && tilted !== tile) { tilted.style.removeProperty('--trx'); tilted.style.removeProperty('--try'); tilted = null; }
    if (!tile || !document.documentElement.dataset.skin || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = tile.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    tile.style.setProperty('--try', (x * 10).toFixed(2) + 'deg'); tile.style.setProperty('--trx', (-y * 10).toFixed(2) + 'deg'); tilted = tile;
  });

  // ---------- boot ----------
  (async () => {
    // With a PIN, nothing of the diary is read until it is typed (the main process enforces it).
    if (window.daybook.lock) {
      await Lock.refresh();
      if (Lock.state().locked) { I18N.lang = I18N.detect(); await Lock.show(); }
    }
    await Store.init();
    // Just switched to an empty diary to add another Yliop account: go straight to signing in.
    if (sessionStorage.getItem('yliop:add-account')) {
      sessionStorage.removeItem('yliop:add-account');
      if (!Store.sync().userId) { Store.setSettings({ setupDone: true, cloudFirst: true }); location.hash = 'people'; }
    }
    if (window.News) News.start();
    if (window.daybook.lock) Lock.startIdle();
    Cloud.on(() => { renderSync(); if (current === 'people' && !typing()) schedule(); });
    go();
    updateLink();
    if (window.daybook.getUpdate) window.daybook.getUpdate().then(st => { upd = st || upd; renderUpdate(); updateArrived(); }).catch(() => {});
    Cloud.init().catch(err => console.warn(err));
    if (window.Recover) Recover.boot();
    if (window.GCal) { GCal.on(() => { if (current === 'settings' && !typing()) schedule(); }); GCal.init().catch(err => console.warn(err)); }
    // (a phone that signs in to an existing diary waits for the first sync instead of making an empty wallet)
    if (!Q.wallets().length && Store.settings().setupDone && !(Store.settings().cloudFirst && !Store.sync().lastPull)) Store.create('wallet', t('My expenses'), { budget: 0, entries: [], order: 0 });
    if (window.daybook.onNav) window.daybook.onNav((h) => { if (location.hash !== '#' + h) location.hash = h; });
    Bills.start(); if (window.Reminders) Reminders.start();
    WidgetFeed.start();
    if (window.daybook.widget && window.daybook.widget.onChanged) window.daybook.widget.onChanged(() => { if (current === 'settings' && !typing()) schedule(); });
    // "Paid" pressed in the desktop widget: open the same payment form here.
    if (window.daybook.onAction) window.daybook.onAction((a) => {
      if (!a || a.type !== 'pay') return;
      const w = Store.get(a.w), b = w && (w.data.bills || []).find(x => x.id === a.b);
      if (b) setTimeout(() => Bills.payModal({ w, b, key: a.k }), 150);
    });
  })();
})();
