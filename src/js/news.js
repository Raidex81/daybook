// "What's new": everything that arrives in Yliop from elsewhere — expenses the email assistant
// adds, events from Google Calendar, things shared with you, what you added on your other
// device. Each one shows on the home screen until you mark it seen (seen on one device = seen on
// all: the list follows the account), and a notification appears on the device.
'use strict';
window.News = (() => {
  const MAX = 80;
  const list = () => Store.settings().news || [];
  const unseen = () => list().filter(n => !n.seen).sort((a, b) => b.at - a.at);
  const discreet = () => !!(window.Lock && Lock.state && Lock.state().enabled && Lock.state().hide);
  const money = (n) => U.money ? U.money(n) : String(n);

  // One addition → one news line.
  function describe(a) {
    const it = a.item, title = it.title || '';
    if (!a.key) {
      const shared = it.owner && Store.me() && it.owner !== Store.me();
      const KIND = { plan: ['calendar', t('New plan'), 'plans'], wallet: ['wallet', t('New wallet'), 'money'], list: ['list', t('New list'), 'lists'],
        routine: ['repeat', t('New routine'), 'routines'], habit: ['repeat', t('New habit'), 'routines'], menu: ['cart', t('New menu'), 'food'], recipe: ['cart', t('New recipe'), 'food'], note: ['note', t('New note'), 'today'] };
      const [ic, label, hash] = KIND[it.kind] || ['plus', t('Something new'), 'today'];
      const d = it.data || {};
      const when = it.kind === 'plan' && d.date ? U.fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' }) + (d.time ? ' · ' + d.time : '') : '';
      return { id: a.id, at: Date.now(), ic, hash, title: shared ? t('{who} shared with you', { who: it.owner_name || t('Someone') }) : label, text: [title, when].filter(Boolean).join(' — ') };
    }
    const o = a.obj || {};
    if (a.key === 'entries') return { id: a.id, at: Date.now(), ic: 'wallet', hash: 'money', title: o.type === 'in' ? t('New income') : t('New expense'), text: `${o.note || o.category || ''} · ${o.type === 'in' ? '+' : '−'}${money(+o.amount || 0)}` };
    if (a.key === 'bills') return { id: a.id, at: Date.now(), ic: 'repeat', hash: 'money', title: t('New fixed payment'), text: `${o.name || ''} · ${money(+o.amount || 0)}` };
    return { id: a.id, at: Date.now(), ic: 'list', hash: 'lists', title: t('New in {list}', { list: title }), text: o.text || '' };
  }

  // New things arrived (from the sync, or from Google Calendar on this device).
  function add(additions, opts = {}) {
    const have = new Set(list().map(n => n.id)), mine = opts.force ? new Set() : Store.localAdds();
    const fresh = additions.filter(a => !have.has(a.id) && !mine.has(a.id)).map(describe);
    if (!fresh.length) return;
    const cut = Date.now() - 3 * 864e5;
    const kept = list().filter(n => !n.seen || n.at > cut);
    Store.setSettings({ news: kept.concat(fresh).sort((a, b) => a.at - b.at).slice(-MAX) });
    notify(fresh);
  }
  function notify(fresh) {
    if (!window.daybook.notify || !Store.settings().setupDone) return;
    const hide = discreet();
    if (fresh.length > 3) return window.daybook.notify({ title: t('Yliop: {n} new things', { n: fresh.length }), body: hide ? t('Open Yliop to see them.') : fresh.slice(0, 4).map(n => n.title).join(' · '), hash: 'today' }).catch(() => {});
    for (const n of fresh) window.daybook.notify({ title: hide ? t('Yliop: something new') : n.title, body: hide ? t('Open Yliop to see it.') : n.text, hash: n.hash || 'today' }).catch(() => {});
  }
  function seen(id) { Store.setSettings({ news: list().map(n => n.id === id ? Object.assign({}, n, { seen: true }) : n) }); }
  function seenAll() { Store.setSettings({ news: list().map(n => n.seen ? n : Object.assign({}, n, { seen: true })) }); }

  function when(ms) {
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
    if (d.toDateString() === U.addDays(now, -1).toDateString()) return t('Yesterday');
    return d.toLocaleDateString(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function card() {
    const u = unseen(); if (!u.length) return '';
    const { esc, icon } = U;
    return `<div class="card dash news-card" id="news-card"><h3>${icon('bell')} ${esc(t("What's new"))}<span class="badge">${u.length}</span><span class="sp"></span><button class="btn ghost small" data-news-all>${icon('check')}${esc(t('All seen'))}</button></h3>
      <ul class="events news">${u.slice(0, 12).map(n => `<li data-news="${esc(n.id)}"><span class="news-ic">${icon(n.ic || 'plus')}</span>
        <a class="ev-t" href="#${esc(/^[a-z]{2,20}$/.test(n.hash) ? n.hash : 'today')}">${esc(n.title)}<small>${esc(n.text || '')}</small></a>
        <span class="ev-w">${esc(when(n.at))}</span><button class="icon-btn" data-news-seen aria-label="${esc(t('Seen'))}" title="${esc(t('Seen'))}">${icon('check')}</button></li>`).join('')}</ul>
      ${u.length > 12 ? `<p class="small muted">${esc(t('And {n} more.', { n: u.length - 12 }))}</p>` : ''}</div>`;
  }
  function bind(el) {
    const c = el.querySelector('#news-card'); if (!c) return;
    c.querySelectorAll('[data-news-seen]').forEach(b => b.onclick = (e) => { e.preventDefault(); seen(b.closest('[data-news]').dataset.news); });
    const all = c.querySelector('[data-news-all]'); if (all) all.onclick = () => seenAll();
  }
  function start() { Store.onAdded(add); }
  return { start, add, card, bind, seen, seenAll, unseen, describe };
})();
