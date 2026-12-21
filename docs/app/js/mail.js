// Important emails on the home screen.
// The email assistant writes a short summary of each important email to the cloud
// (table email_digest). Yliop only reads them: tap one to read the summary here, and
// open the email in Gmail only if you want to.
'use strict';
window.Mail = (() => {
  let list = null, loading = false, error = '', openId = null, loadedAt = 0, timer = null;
  const STALE = 5 * 60 * 1000;
  const TAGS = { escola: '#e8930c', school: '#e8930c', banco: '#2e9e5b', bank: '#2e9e5b', contas: '#2e9e5b', bills: '#2e9e5b', 'saúde': '#e0457b', health: '#e0457b', apps: '#7b5cf0', governo: '#3b63e6', government: '#3b63e6', pessoal: '#0f9d8a', personal: '#0f9d8a' };
  const colorOf = (tag) => TAGS[String(tag || '').trim().toLowerCase()] || '#2f6fed';
  const safeUrl = (u) => /^https:\/\/mail\.google\.com\//.test(String(u || '')) ? String(u) : '';
  const signedIn = () => !!(window.Cloud && Cloud.configured && Cloud.status() === 'ok' && Cloud.user());

  function when(isoStr) {
    const d = new Date(isoStr); if (isNaN(d)) return '';
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
    if (d.toDateString() === U.addDays(now, -1).toDateString()) return t('Yesterday');
    return d.toLocaleDateString(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function rows() {
    const { esc, icon } = U;
    if (!signedIn()) return `<p class="muted">${esc(t('Sign in to Yliop (Settings) to see the summaries of your important emails here.'))}</p>`;
    if (list === null) return `<p class="muted">${esc(loading ? t('Loading…') : error || t('Loading…'))}</p>`;
    if (!list.length) return `<p class="muted">${esc(error || t('No important emails right now.'))}</p>`;
    // With emails from more than one inbox, each row says which inbox it came to.
    const many = new Set(list.map(m => m.account || '')).size > 1;
    return `<ul class="events mails">${list.map(m => {
      const open = m.id === openId, url = safeUrl(m.gmail_url);
      return `<li class="ml${open ? ' open' : ''}" data-ml="${esc(m.id)}">
        <button class="ml-head" aria-expanded="${open}" data-ml-toggle><span class="dot" style="background:${colorOf(m.tag)}"></span><span class="ev-t">${esc(m.subject || t('(no subject)'))}<small>${esc(m.sender)}${m.tag ? ' · ' + esc(m.tag) : ''}${many ? ' · ' + esc(m.account || t('Main inbox')) : ''}</small></span><span class="ev-w">${esc(when(m.received_at))}</span></button>
        ${open ? `<div class="ml-body"><p>${esc(m.summary || t('No summary.'))}</p><div class="ml-act">${url ? `<button class="btn pri" data-ml-gmail>${icon('open')}${esc(t('Open in Gmail'))}</button>` : ''}<button class="btn" data-ml-seen>${icon('check')}${esc(t('Seen'))}</button></div></div>` : ''}</li>`;
    }).join('')}</ul>`;
  }

  // ---------- the email behind an event ----------
  // Events the email assistant created carry the Gmail link in their description.
  const linkIn = (text) => { const m = String(text || '').match(/https:\/\/mail\.google\.com\/[^\s"'<>]+/); return m ? m[0] : ''; };
  function threadOf(url) {
    const dec = url.match(/thread-f:(\d{6,25})/); if (dec) { try { return BigInt(dec[1]).toString(16); } catch { return ''; } }
    const hex = url.match(/#[a-z]+\/(?:[a-z-]+\/)?([0-9a-f]{12,20})(?:$|[?&/])/i); return hex ? hex[1].toLowerCase() : '';
  }
  const fromEmail = (p) => !!linkIn(p && p.data && p.data.note);
  async function showForPlan(p) {
    const { esc, icon } = U, url = safeUrl(linkIn(p.data.note)); if (!url) return;
    const note = String(p.data.note || '').replace(/https:\/\/mail\.google\.com\/\S+/g, '').trim();
    U.modal(`<div class="mail-pop" id="mail-pop"><h2>${icon('mail')} ${esc(p.title)}</h2><p class="muted">${esc(t('Loading…'))}</p></div>`, () => {});
    let m = null; try { m = signedIn() ? await Cloud.emailByThread(threadOf(url)) : null; } catch { m = null; }
    const box = document.getElementById('mail-pop'); if (!box) return;
    const atts = m && Array.isArray(m.attachments) ? m.attachments.filter(x => typeof x === 'string').slice(0, 30) : [];
    const date = m && m.received_at ? new Date(m.received_at).toLocaleString(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
    box.innerHTML = `<h2>${icon('mail')} ${esc(m && m.subject ? m.subject : p.title)}</h2>
      ${m ? `<p class="muted mail-meta">${esc(t('Sent by'))} <b>${esc(m.sender)}</b>${date ? ' · ' + esc(date) : ''}</p>` : `<p class="muted mail-meta">${esc(t('This event came from an email.'))}</p>`}
      <div class="mail-text">${esc(m && m.body ? m.body : (m && m.summary) || note || t('The text of this email is not in Yliop yet. Open it in Gmail.'))}</div>
      ${atts.length ? `<div class="mail-atts"><b>${icon('clip')} ${esc(t('Attachments'))}</b>${atts.map(a => `<span class="pill">${esc(a)}</span>`).join('')}<small class="muted">${esc(t('Attachments open in Gmail.'))}</small></div>` : ''}
      <div class="row end"><button type="button" class="btn" data-x>${esc(t('Close'))}</button><button type="button" class="btn pri" data-gm>${icon('open')}${esc(t('Open in Gmail'))}</button></div>`;
    box.querySelector('[data-x]').onclick = U.closeModal;
    box.querySelector('[data-gm]').onclick = () => window.daybook.openExternal(m && safeUrl(m.gmail_url) || url);
  }

  function card() {
    if (!(window.Cloud && Cloud.configured)) return '';
    return `<div class="card dash mail-card" id="mail-card"><h3>${U.icon('mail')} ${U.esc(t('Important emails'))}<span class="sp"></span>${list && list.length ? `<span class="badge">${list.length}</span>` : ''}</h3><div class="ml-list">${rows()}</div></div>`;
  }

  function paint() {
    const c = document.getElementById('mail-card'); if (!c) return;
    c.outerHTML = card();
    bind(document);
  }

  async function load(force) {
    if (!signedIn() || loading) return;
    if (!force && list !== null && Date.now() - loadedAt < STALE) return;
    loading = true;
    try { list = await Cloud.emails(); error = ''; loadedAt = Date.now(); }
    catch (e) { error = navigator.onLine ? t('Could not load your emails right now.') : t('No internet connection.'); if (list === null) list = []; }
    finally { loading = false; paint(); }
  }

  function bind(root) {
    const c = (root || document).querySelector ? (root || document).querySelector('#mail-card') : null;
    if (!c) return;
    c.querySelectorAll('[data-ml-toggle]').forEach(b => b.onclick = () => {
      const id = b.closest('[data-ml]').dataset.ml;
      openId = openId === id ? null : id; paint();
    });
    c.querySelectorAll('[data-ml-gmail]').forEach(b => b.onclick = () => {
      const m = (list || []).find(x => x.id === b.closest('[data-ml]').dataset.ml);
      const url = m && safeUrl(m.gmail_url);
      if (url) window.daybook.openExternal(url);
    });
    c.querySelectorAll('[data-ml-seen]').forEach(b => b.onclick = async () => {
      const id = b.closest('[data-ml]').dataset.ml;
      const before = list;
      list = (list || []).filter(x => x.id !== id); if (openId === id) openId = null; paint();
      try { await Cloud.markEmailSeen(id); }
      catch { list = before; paint(); U.toast(t('Could not save. Try again.')); }
    });
    load(false);
    if (!timer) {
      timer = setInterval(() => load(true), 10 * 60 * 1000);
      window.addEventListener('focus', () => load(false));
      if (Cloud.on) Cloud.on((s) => { if (s === 'ok') load(false); else if (s === 'signed-out' || s === 'off') { list = null; openId = null; paint(); } });
    }
  }

  return { fromEmail, showForPlan, threadOf, card, bind, load, _test: { colorOf, safeUrl, when } };
})();
