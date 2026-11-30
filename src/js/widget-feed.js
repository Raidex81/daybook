// Builds the list for the desktop widget (what to pay and do next, and when) and sends it to it.
'use strict';
window.WidgetFeed = (() => {
  const LIMIT = 8;
  function whenLabel(iso, time) {
    const today = U.iso(), tomorrow = U.iso(U.addDays(new Date(), 1));
    const tm = time ? ' ' + time : '';
    if (iso < today) return U.fmtDate(iso, { day: 'numeric', month: 'short' });
    if (iso === today) return t('Today') + tm;
    if (iso === tomorrow) return t('Tomorrow') + tm;
    if (iso <= U.iso(U.addDays(new Date(), 6))) return U.cap(U.fmtDate(iso, { weekday: 'short' }).replace('.', '')) + tm;
    return U.fmtDate(iso, { day: 'numeric', month: 'short' }) + tm;
  }
  function build() {
    const s = Store.settings(), day = U.iso(), now = new Date(), nowHM = U.pad(now.getHours()) + ':' + U.pad(now.getMinutes());
    const rows = [];
    for (const x of Bills.upcoming(60)) {
      rows.push({ kind: 'pay', urgent: x.now, sort: (x.now ? '0' : '1') + x.due, title: x.b.name,
        sub: Bills.amountLabel(x.b) + ' · ' + Bills.periodLabel(x.key),
        when: x.now ? '' : whenLabel(x.due), hash: x.now ? 'today' : 'money',
        action: x.now ? { type: 'pay', w: x.w.id, b: x.b.id, k: x.key } : null });
    }
    const until = U.iso(U.addDays(now, 14));
    Store.all('plan').filter(p => !p.data.done && p.data.date <= until && (p.data.date > day || (p.data.date === day && (!p.data.time || p.data.time >= nowHM))))
      .forEach(p => rows.push({ kind: 'plan', sort: '1' + p.data.date + (p.data.time || '00:00'), title: p.title || t('Untitled'), sub: p.data.note ? String(p.data.note).split('\n')[0].slice(0, 80) : '', when: whenLabel(p.data.date, p.data.time), hash: 'plans' }));
    const tasks = Store.all('list').find(x => x.data.today);
    (tasks ? tasks.data.rows || [] : []).filter(r => !r.done).forEach(r => rows.push({ kind: 'task', sort: '1' + day + '~', title: r.text, sub: t("Today's tasks"), when: t('Today'), hash: 'today' }));
    rows.sort((a, b) => a.sort.localeCompare(b.sort));
    return {
      lang: I18N.lang, theme: document.documentElement.dataset.theme, accent: s.accent,
      updated: U.pad(now.getHours()) + ':' + U.pad(now.getMinutes()),
      labels: { title: t('Coming up'), open: t('Open Yliop'), hide: t('Hide the widget'), paid: t('Paid'), empty: t('Nothing coming up. Enjoy!'), updated: t('Updated at') },
      rows: rows.slice(0, LIMIT).map(({ sort, ...r }) => r)
    };
  }
  const push = () => { if (window.daybook.widget && Store.settings().setupDone) window.daybook.widget.feed(build()).catch(() => {}); };
  function start() {
    if (!window.daybook.widget) return;
    Store.on(U.debounce(push, 600));
    setInterval(push, 60 * 1000);
    push();
  }
  return { build, push, start };
})();
