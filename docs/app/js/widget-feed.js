// Builds the list for the desktop widget (what to pay and do next, and when) and sends it to it.
'use strict';
window.WidgetFeed = (() => {
  const LIMIT = 8;
  // Looks for the desktop widget (Settings › Reminders). Names are shown as they are.
  const THEMES = [['neon', 'Neon', '#22e4ff', '#b44dff', '#070b1a'], ['aurora', 'Aurora', '#3dffc5', '#8a5cff', '#04131a'], ['synthwave', 'Synthwave', '#ff3cac', '#2b86ff', '#12001f'],
    ['solar', 'Solar', '#ffb347', '#ff4f6d', '#140a05'], ['matrix', 'Matrix', '#00ff88', '#00b85c', '#010603'], ['frost', 'Frost', '#2f6fed', '#7c5ce6', '#eef4ff'], ['graphite', 'Graphite', '#ffffff', '#6d6d78', '#0b0b0d']];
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
        when: x.now ? '' : whenLabel(x.due), at: x.due, allDay: true, hash: x.now ? 'today' : 'money',
        action: x.now ? { type: 'pay', w: x.w.id, b: x.b.id, k: x.key } : null });
    }
    const until = U.iso(U.addDays(now, 14));
    Store.all('plan').filter(p => !p.data.done && p.data.date <= until && (p.data.date > day || (p.data.date === day && (!p.data.time || p.data.time >= nowHM))))
      .forEach(p => rows.push({ kind: 'plan', sort: '1' + p.data.date + (p.data.time || '00:00'), title: p.title || t('Untitled'), sub: p.data.note ? String(p.data.note).split('\n')[0].slice(0, 80) : '', when: whenLabel(p.data.date, p.data.time), at: p.data.time ? p.data.date + 'T' + p.data.time : p.data.date, allDay: !p.data.time, hash: 'plans' }));
    const tasks = Store.all('list').find(x => x.data.today);
    (tasks ? tasks.data.rows || [] : []).filter(r => !r.done).forEach(r => rows.push({ kind: 'task', sort: '1' + day + '~', title: r.text, sub: t("Today's tasks"), when: t('Today'), at: day, allDay: true, hash: 'today' }));
    rows.sort((a, b) => a.sort.localeCompare(b.sort));
    return {
      lang: I18N.lang, wtheme: THEMES.some(x => x[0] === s.widgetTheme) ? s.widgetTheme : 'neon',
      updated: U.pad(now.getHours()) + ':' + U.pad(now.getMinutes()),
      labels: { title: t('Coming up'), open: t('Open Yliop'), hide: t('Hide the widget'), paid: t('Paid'), empty: t('Nothing coming up. Enjoy!'), synced: t('Updated at'),
        next: t('Next up'), overdue: t('To pay'), now: t('Now'), today: t('Today'), tomorrow: t('Tomorrow'), day: t('day'), days: t('days'), daysShort: t('d'), hours: t('hours'), inX: t('in {x}') },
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
  // Just before Yliop locks: the widget shows only that it is locked (in the right language and look).
  const pushLocked = () => { if (window.daybook.widget) window.daybook.widget.feed({ locked: true, lang: I18N.lang, wtheme: Store.settings().widgetTheme || 'neon', labels: { locked: t('Yliop is locked'), open: t('Open Yliop'), hide: t('Hide the widget') } }).catch(() => {}); };
  return { build, push, pushLocked, start, THEMES };
})();
