// Forgotten account password, in three steps, all inside Yliop:
// 1) the email, 2) the link from the email (opens Yliop by itself, or is pasted), 3) the new password.
'use strict';
window.Recover = (() => {
  const { esc, icon } = U;
  const pwFields = () => `<label class="f">${esc(t('New password'))}<input class="i" name="p1" type="password" minlength="10" required autocomplete="new-password"></label>
    <label class="f">${esc(t('Repeat the new password'))}<input class="i" name="p2" type="password" required autocomplete="new-password"></label>
    <p class="small muted">${esc(t('At least 10 characters, with letters and numbers.'))}</p>`;
  const checkPw = (f) => {
    const a = f.p1.value, b = f.p2.value;
    if (!Cloud.strongPassword(a)) return t('For a new account, use a password with at least 10 characters, letters and numbers.');
    if (a !== b) return t('The two passwords are different.');
    return '';
  };

  // Step 1
  function start(email) {
    U.modal(`<h2>${esc(t('Reset your password'))}</h2><form class="stack" id="rc1">
      <p class="muted">${esc(t("Type the email of your Yliop account. We'll send you a link to choose a new password."))}</p>
      <label class="f">${esc(t('Email'))}<input class="i" name="email" type="email" required autocomplete="email" value="${esc(email || '')}"></label>
      <p class="small" id="rc-msg" role="status"></p>
      <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Send the link'))}</button></div></form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#rc1').onsubmit = async (e) => {
        e.preventDefault(); const em = e.target.email.value.trim(), msg = c.querySelector('#rc-msg');
        msg.textContent = t('One moment…');
        try { await Cloud.resetPassword(em); waitForLink(em); }
        catch (err) { msg.textContent = /rate|seconds|too many/i.test(err.message) ? t('Too many emails were sent. Wait a little and try again.') : err.message; }
      };
    });
  }

  // Step 2
  function waitForLink(email, note) {
    U.modal(`<h2>${esc(t('Check your email'))}</h2><form class="stack" id="rc2">
      <p>${esc(t('If {e} has a Yliop account, an email with a link is on its way. Open it on this computer and click the link: Yliop opens by itself.', { e: email }))}</p>
      <p class="small muted">${esc(t('The link works once, for one hour. Not there? Look in Spam.'))}</p>
      <label class="f">${esc(t('If a browser page opens instead, copy its whole address (or right-click the link in the email › Copy link) and paste it here:'))}
        <textarea class="i" name="link" rows="3" spellcheck="false" placeholder="https://…"></textarea></label>
      <p class="small" id="rc-msg" role="status">${esc(note || '')}</p>
      <div class="row end"><button type="button" class="btn ghost" data-again>${esc(t('Send again'))}</button><span class="sp"></span><button type="button" class="btn" data-x>${esc(t('Close'))}</button><button class="btn pri">${esc(t('Continue'))}</button></div></form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('[data-again]').onclick = () => start(email);
      c.querySelector('#rc2').onsubmit = (e) => { e.preventDefault(); open(e.target.link.value, c.querySelector('#rc-msg')); };
    });
  }

  // Step 2 → 3: check the link, then ask for the new password.
  async function open(text, msgEl) {
    const say = (m) => { if (msgEl) msgEl.textContent = m; else U.toast(m); };
    say(t('One moment…'));
    let s;
    try { s = await Cloud.openRecovery(text); }
    catch (err) { say(err.message); return; }
    U.modal(`<h2>${esc(t('Choose a new password'))}</h2><form class="stack" id="rc3">
      <p class="muted">${esc(t('For {e}', { e: s.user.email }))}</p>${pwFields()}
      <p class="small" id="rc-msg" role="status"></p>
      <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${icon('lock')}${esc(t('Save the new password'))}</button></div></form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#rc3').onsubmit = async (e) => {
        e.preventDefault(); const msg = c.querySelector('#rc-msg'); const bad = checkPw(e.target); if (bad) { msg.textContent = bad; return; }
        msg.textContent = t('One moment…');
        try { await Cloud.finishRecovery(s, e.target.p1.value); U.closeModal(); U.toast(t("Password changed. You're signed in.")); if (location.hash !== '#people') location.hash = 'people'; }
        catch (err) { msg.textContent = /different from the old/i.test(err.message) ? t('Choose a password you have not used before.') : /expired|invalid|jwt/i.test(err.message) ? t('This link has expired or was already used. Ask for a new one.') : err.message; }
      };
    });
  }

  // Signed in: change the password (the current one is asked first).
  function change() {
    U.modal(`<h2>${esc(t('Change password'))}</h2><form class="stack" id="rcc">
      <label class="f">${esc(t('Current password'))}<input class="i" name="cur" type="password" required autocomplete="current-password"></label>${pwFields()}
      <p class="small" id="rc-msg" role="status"></p>
      <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save the new password'))}</button></div></form>`, (c) => {
      c.querySelector('[data-x]').onclick = U.closeModal;
      c.querySelector('#rcc').onsubmit = async (e) => {
        e.preventDefault(); const msg = c.querySelector('#rc-msg'); const bad = checkPw(e.target); if (bad) { msg.textContent = bad; return; }
        msg.textContent = t('One moment…');
        try { await Cloud.changePassword(e.target.cur.value, e.target.p1.value); U.closeModal(); U.toast(t('Password changed')); }
        catch (err) { msg.textContent = /different from the old/i.test(err.message) ? t('Choose a password you have not used before.') : err.message; }
      };
    });
  }

  // A link that opened Yliop (yliop://reset…). Asked for after unlocking too.
  async function takeLink() {
    const a = window.daybook.auth; if (!a || !Cloud.configured) return;
    const l = await a.takeLink().catch(() => null);
    if (l) open(l);
  }
  function start2() {
    const a = window.daybook.auth; if (!a) return;
    a.onLink(() => takeLink());
    window.addEventListener('yliop:unlocked', () => takeLink());
    takeLink();
  }
  return { start, waitForLink, open, change, boot: start2 };
})();
