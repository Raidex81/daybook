// PIN lock: the screen that covers Yliop until the PIN is right, the automatic lock after some
// minutes without use, and Ctrl+L to lock at once. The PIN is checked in the main process, which
// also keeps the diary closed while Yliop is locked.
'use strict';
window.Lock = (() => {
  const api = () => window.daybook.lock;
  let st = { enabled: false, locked: false, minutes: 0, hide: true, encrypted: false };
  let last = Date.now(), showing = null;

  const bio = () => window.daybook.biometric || null;
  let bioAvail = null;
  async function refresh() {
    try { st = await api().status(); } catch { /* older main */ }
    if (bioAvail === null && bio()) bioAvail = await bio().available().catch(() => false);
    st.bioAvail = !!bioAvail;
    return st;
  }
  const state = () => st;
  const fmtWait = (ms) => { const s = Math.ceil(ms / 1000); return s >= 60 ? t('{n} min', { n: Math.ceil(s / 60) }) : t('{n} s', { n: s }); };

  // Shows the lock screen; resolves when the right PIN is typed.
  function show() {
    if (showing) return showing;
    showing = new Promise((resolve) => {
      const { esc } = U;
      const el = document.createElement('div');
      el.id = 'lock-screen'; el.className = 'lock-screen'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      const mark = document.querySelector('.brand-mark');
      el.innerHTML = `<div class="lock-card">
        <div class="lock-logo">${mark ? mark.outerHTML : ''}</div>
        <h1>${esc(t('Yliop is locked'))}</h1>
        <p class="muted">${esc(t('Type your PIN to open your diary.'))}</p>
        <form id="lock-f" autocomplete="off"><input class="i lock-pin" id="lock-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="12" aria-label="PIN" autofocus>
          <button class="btn pri" id="lock-go">${esc(t('Unlock'))}</button></form>
        <p class="lock-msg" id="lock-msg" role="status"></p>
        ${st.bio && bio() ? `<button type="button" class="btn lock-bio" id="lock-bio">${U.icon('finger')}${esc(t('Use fingerprint'))}</button>` : ''}
        <button type="button" class="btn ghost small" id="lock-forgot">${esc(t('Forgot your PIN?'))}</button>
      </div>`;
      document.body.appendChild(el);
      document.getElementById('app').setAttribute('aria-hidden', 'true');
      const pin = el.querySelector('#lock-pin'), msg = el.querySelector('#lock-msg'), go = el.querySelector('#lock-go');
      let timer = null;
      const wait = (ms) => {
        clearInterval(timer); go.disabled = true; pin.disabled = true;
        const end = Date.now() + ms;
        const tick = () => { const left = end - Date.now(); if (left <= 0) { clearInterval(timer); go.disabled = false; pin.disabled = false; msg.textContent = ''; pin.focus(); return; } msg.textContent = t('Too many wrong PINs. Try again in {t}.', { t: fmtWait(left) }); };
        tick(); timer = setInterval(tick, 1000);
      };
      refresh().then(s => { if (s.waitMs > 0) wait(s.waitMs); });
      setTimeout(() => pin.focus(), 50);
      const opened = async () => {
        clearInterval(timer); el.remove(); document.getElementById('app').removeAttribute('aria-hidden');
        showing = null; last = Date.now(); await refresh(); resolve(); window.dispatchEvent(new Event('yliop:unlocked'));
      };
      // Fingerprint: the phone gives back the PIN only after a good fingerprint; it is checked like a typed one.
      const tryBio = async () => {
        if (!st.bio || !bio()) return;
        const b = await bio().unlock().catch(() => null);
        if (b && b.pin) { const r = await api().verify(b.pin).catch(() => ({ ok: false })); if (r.ok) return opened(); }
        if (b && (b.invalid || b.none || b.pin)) {
          await api().setBio(false).catch(() => {}); st.bio = false;
          const bb = el.querySelector('#lock-bio'); if (bb) bb.remove();
          msg.textContent = t('The fingerprints on this phone changed, so fingerprint unlock was turned off. Type your PIN; you can turn it on again in Settings › Security.');
        }
      };
      const bb = el.querySelector('#lock-bio'); if (bb) bb.onclick = () => tryBio();
      if (st.bio && bio()) setTimeout(tryBio, 350);
      el.querySelector('#lock-f').onsubmit = async (e) => {
        e.preventDefault();
        const r = await api().verify(pin.value).catch(() => ({ ok: false }));
        pin.value = '';
        if (r.ok) return opened();
        el.querySelector('.lock-card').classList.remove('shake'); void el.offsetWidth; el.querySelector('.lock-card').classList.add('shake');
        if (r.waitMs > 0) wait(r.waitMs); else msg.textContent = r.left ? t('Wrong PIN. {n} tries left before a pause.', { n: r.left }) : t('Wrong PIN.');
      };
      el.querySelector('#lock-forgot').onclick = () => {
        const card = el.querySelector('.lock-card');
        card.innerHTML = `<h1>${esc(t('Forgot your PIN?'))}</h1>
          <p class="muted">${esc(t('Without the PIN, Yliop can only start again from zero on this computer: everything it keeps here is deleted and the PIN is removed. If you sign in again afterwards, your diary comes back from the cloud. Anything that was only on this computer is lost.'))}</p>
          <div class="row" style="justify-content:center;gap:10px;margin-top:14px"><button class="btn" id="lock-back">${esc(t('Back'))}</button><button class="btn danger" id="lock-wipe">${esc(t('Delete and start again'))}</button></div>`;
        card.querySelector('#lock-back').onclick = () => { el.remove(); showing = null; show().then(resolve); };
        card.querySelector('#lock-wipe').onclick = () => api().reset();
      };
    });
    return showing;
  }

  // Locks now (if a PIN is set): the main process closes the diary, the screen covers everything.
  async function lockNow() {
    if (!st.enabled || showing) return;
    if (window.WidgetFeed) await WidgetFeed.pushLocked();
    await api().lock().catch(() => {});
    st.locked = true;
    U.closeModal && U.closeModal();
    await show();
    if (window.App) App.render();
    if (window.WidgetFeed) WidgetFeed.push();
  }

  function startIdle() {
    const touch = () => { last = Date.now(); };
    ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart', 'focus'].forEach(ev => window.addEventListener(ev, touch, { passive: true, capture: true }));
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'l' && st.enabled) { e.preventDefault(); lockNow(); } });
    setInterval(() => { if (st.enabled && st.minutes > 0 && !showing && Date.now() - last > st.minutes * 60e3) lockNow(); }, 15e3);
  }

  // Settings › Security
  function card() {
    const { esc, icon } = U;
    const mins = [[1, t('1 minute')], [5, t('5 minutes')], [15, t('15 minutes')], [30, t('30 minutes')], [60, t('1 hour')], [0, t('Only when Yliop opens')]];
    return `<div class="card" id="sec-card"><h2>${icon('lock')} ${esc(t('Security'))}</h2>
      <p class="small muted">${esc(U.WEB ? t('Your diary on this phone is stored encrypted, in a place only Yliop can reach.') : st.encrypted ? t('Your diary and its backups on this computer are encrypted with your Windows account: copied to another computer or opened by another Windows user, they can\'t be read.') : t('This computer cannot encrypt files for Yliop.'))}</p>
      ${st.enabled ? `<p class="sec-on">${icon('check')} ${esc(t('PIN lock is on.'))}</p>
        <div class="fgrid"><label class="f">${esc(t('Lock after'))}<select class="i" id="sec-min">${mins.map(([v, l]) => `<option value="${v}" ${st.minutes === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
        ${st.bioAvail ? `<label class="choice"><input type="checkbox" id="sec-bio" ${st.bio ? 'checked' : ''}>${icon('finger')} ${esc(t('Unlock with fingerprint'))}</label>` : ''}
        <label class="choice"><input type="checkbox" id="sec-hide" ${st.hide ? 'checked' : ''}>${esc(t('Discreet reminders: no names or amounts in notifications'))}</label>
        <div class="row" style="margin-top:10px"><button class="btn" data-sec-now>${icon('lock')}${esc(t('Lock now'))} <span class="small muted">Ctrl+L</span></button><button class="btn" data-sec-change>${esc(t('Change PIN'))}</button><button class="btn ghost" data-sec-off>${esc(t('Turn off'))}</button></div>`
      : `<p class="small muted">${esc(t('With a PIN, Yliop opens locked, locks itself when you leave it, and nobody at this computer can see your money or plans without the PIN.'))}</p><button class="btn pri" data-sec-on>${icon('lock')}${esc(t('Turn on PIN lock'))}</button>`}
    </div>`;
  }

  function pinModal(mode) { // mode: 'on' | 'change' | 'off'
    const { esc } = U;
    const needCurrent = mode !== 'on', needNew = mode !== 'off';
    U.modal(`<h2>${esc(mode === 'on' ? t('Turn on PIN lock') : mode === 'change' ? t('Change PIN') : t('Turn off PIN lock'))}</h2>
      <form class="stack" id="pinf" autocomplete="off">
        ${needCurrent ? `<label class="f">${esc(t('Current PIN'))}<input class="i" name="cur" type="password" inputmode="numeric" pattern="[0-9]{4,12}" maxlength="12" required></label>` : ''}
        ${needNew ? `<label class="f">${esc(t('New PIN (4 to 12 digits)'))}<input class="i" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,12}" maxlength="12" required></label>
          <label class="f">${esc(t('Repeat the new PIN'))}<input class="i" name="pin2" type="password" inputmode="numeric" pattern="[0-9]{4,12}" maxlength="12" required></label>
          <p class="small muted">${esc(t('Avoid easy PINs like 1234 or your birthday. If you forget it, Yliop can only start again from zero on this computer (your diary comes back from the cloud when you sign in).'))}</p>` : ''}
        <p class="small" id="pinmsg" role="status" style="color:var(--bad)"></p>
        <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div>
      </form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#pinf').onsubmit = async (e) => {
        e.preventDefault(); const f = new FormData(e.target), m = c.querySelector('#pinmsg');
        if (needNew) {
          const p = String(f.get('pin'));
          if (p !== String(f.get('pin2'))) { m.textContent = t('The two PINs are different.'); return; }
          if (/^(\d)\1+$/.test(p) || '0123456789012'.includes(p) || '9876543210987'.includes(p)) { m.textContent = t('That PIN is too easy to guess. Choose another.'); return; }
        }
        const r = mode === 'off' ? await api().off(f.get('cur')) : await api().set({ pin: f.get('pin'), current: f.get('cur'), minutes: st.enabled ? st.minutes : 5, hide: st.hide });
        if (!r.ok) { m.textContent = r.wrong ? t('The current PIN is wrong.') : t('Use 4 to 12 digits.'); return; }
        U.closeModal(); await refresh(); U.toast(mode === 'off' ? t('PIN lock turned off') : t('PIN saved')); App.render();
      };
    });
  }

  function bind(el) {
    const q = (s) => el.querySelector(s);
    if (q('[data-sec-on]')) q('[data-sec-on]').onclick = () => pinModal('on');
    if (q('[data-sec-change]')) q('[data-sec-change]').onclick = () => pinModal('change');
    if (q('[data-sec-off]')) q('[data-sec-off]').onclick = () => pinModal('off');
    if (q('[data-sec-now]')) q('[data-sec-now]').onclick = () => lockNow();
    const sb = q('#sec-bio');
    if (sb) sb.onchange = async () => {
      if (sb.checked) {
        const pin = await askPin(); if (pin == null) { sb.checked = false; return; }
        const r = await api().set({ current: pin, minutes: st.minutes, hide: st.hide }).catch(() => ({ ok: false }));
        if (!r.ok) { sb.checked = false; U.toast(t('The current PIN is wrong.')); return; }
        const ok = await bio().enable(pin).catch(() => false);
        if (!ok) { sb.checked = false; U.toast(t('Fingerprint unlock was not turned on.')); return; }
        await api().setBio(true); U.toast(t('Fingerprint unlock is on'));
      } else { await bio().disable().catch(() => {}); await api().setBio(false); U.toast(t('Fingerprint unlock turned off')); }
      await refresh(); App.render();
    };
    const save = async () => {
      // changing these needs no PIN while unlocked; the main process checks we are unlocked
      const r = await api().set({ current: null, minutes: Number(q('#sec-min').value), hide: q('#sec-hide').checked }).catch(() => ({ ok: false }));
      if (!r.ok) { // the main process asks for the PIN to change anything when a PIN exists
        const cur = await askPin(); if (cur == null) { App.render(); return; }
        const r2 = await api().set({ current: cur, minutes: Number(q('#sec-min').value), hide: q('#sec-hide').checked });
        if (!r2.ok) U.toast(t('The current PIN is wrong.'));
      }
      await refresh(); App.render();
    };
    if (q('#sec-min')) q('#sec-min').onchange = save;
    if (q('#sec-hide')) q('#sec-hide').onchange = save;
  }
  function askPin() {
    return new Promise((resolve) => {
      const { esc } = U; let done = false;
      U.modal(`<h2>${esc(t('Type your PIN'))}</h2><form class="stack" id="askp" autocomplete="off"><input class="i" name="p" type="password" inputmode="numeric" pattern="[0-9]{4,12}" maxlength="12" required autofocus>
        <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('OK'))}</button></div></form>`, (c) => {
        c.querySelector('[data-x]').onclick = () => { done = true; U.closeModal(); resolve(null); };
        c.querySelector('#askp').onsubmit = (e) => { e.preventDefault(); done = true; const v = new FormData(e.target).get('p'); U.closeModal(); resolve(v); };
      });
    });
  }

  return { refresh, state, show, lockNow, startIdle, card, bind };
})();
