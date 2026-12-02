// Views: Weekly menu and Food ideas (basic recipes for days you don't know what to cook).
'use strict';
let menuWeek = null, foodTag = '', foodQuery = '';

window.Recipes = {
  all() {
    const tr = (I18N.content[I18N.lang] || {}).recipes || {};
    const builtIn = D.RECIPES.map(r => Object.assign({ builtIn: true }, r, tr[r.id] || {}));
    const mine = Store.all('recipe').map(it => ({ id: it.id, item: it, name: it.title, time: it.data.time, serves: it.data.serves, tags: it.data.tags || [], ing: it.data.ing || [], steps: it.data.steps || [] }));
    return mine.concat(builtIn);
  },
  byName(name) { const n = String(name || '').trim().toLowerCase(); return n ? this.all().find(r => r.name.toLowerCase() === n) : null; }
};

function getMenu(ws, create) {
  let m = Q.menuFor(ws);
  if (!m && create) m = Store.create('menu', t('Menu · week of {d}', { d: U.fmtDate(ws, { day: 'numeric', month: 'short' }) }), { weekStart: ws, days: {} });
  return m;
}
function shoppingList(title) {
  let l = Store.all('list').find(x => x.data.type === 'shopping' && x.title === title);
  if (!l) l = Store.create('list', title, { type: 'shopping', rows: [] });
  return l;
}
function addIngredients(list, ings) {
  Store.update(list.id, d => {
    d.rows = d.rows || [];
    for (const g of ings) if (!d.rows.some(r => r.text.toLowerCase() === g.toLowerCase() && !r.done)) d.rows.push({ id: U.uid(), text: g, done: false });
  });
}

V.menu = {
  title: () => t('Weekly menu'),
  sub: () => t('Plan the week, then turn it into a shopping list'),
  render(el) {
    const { esc, icon } = U;
    if (!menuWeek) menuWeek = U.iso(U.weekStart());
    const m = getMenu(menuWeek, false);
    const days = (m && m.data.days) || {};
    const ro = m && !Store.canEdit(m);
    const names = Recipes.all().map(r => r.name);
    el.innerHTML = `
      <div class="toolbar">
        <button class="icon-btn" data-wk="-7" aria-label="${esc(t('Previous week'))}">${icon('left')}</button>
        <strong style="min-width:200px;text-align:center">${esc(t('Week of {d}', { d: U.fmtDate(menuWeek, { day: 'numeric', month: 'long' }) }))}</strong>
        <button class="icon-btn" data-wk="7" aria-label="${esc(t('Next week'))}">${icon('right')}</button>
        ${m ? UI.shareBadge(m) : ''}<span class="sp"></span>
        ${ro ? '' : `<button class="btn" data-fill>${icon('dice')}${esc(t('Fill empty days'))}</button>`}
        <button class="btn" data-shop>${icon('cart')}${esc(t('Make shopping list'))}</button>
        <a class="btn" href="#print" data-print-menu>${icon('print')}${esc(t('Print'))}</a>
        ${m && Store.mine(m) ? UI.shareBtn(m) : ''}
      </div>
      <div class="card">
        <div class="menu-grid">
          <span></span><span class="h">${esc(t('Lunch'))}</span><span class="h">${esc(t('Dinner'))}</span>
          ${U.dowLong().map((d, i) => `<span class="day">${esc(d)}<div class="small muted">${esc(U.fmtDate(U.iso(U.addDays(U.parse(menuWeek), i)), { day: 'numeric', month: 'short' }))}</div></span>
            ${['lunch', 'dinner'].map(k => `<input class="i" list="recipe-names" data-day="${i}" data-meal="${k}" value="${esc((days[i] || {})[k] || '')}" ${ro ? 'disabled' : ''} placeholder="—">`).join('')}`).join('')}
        </div>
        <datalist id="recipe-names">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <p class="small muted" style="margin:12px 0 0">${esc(t('Tip: pick a dish from Food ideas and its ingredients go straight into the shopping list.'))}</p>
      </div>`;
    el.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => { menuWeek = U.iso(U.addDays(U.parse(menuWeek), Number(b.dataset.wk))); V.menu.render(el); });
    el.querySelectorAll('.menu-grid input').forEach(inp => inp.onchange = () => {
      const mm = getMenu(menuWeek, true);
      Store.update(mm.id, d => { d.days = d.days || {}; d.days[inp.dataset.day] = d.days[inp.dataset.day] || {}; d.days[inp.dataset.day][inp.dataset.meal] = inp.value.trim(); });
    });
    const fill = el.querySelector('[data-fill]');
    if (fill) fill.onclick = () => {
      const mm = getMenu(menuWeek, true); const pool = Recipes.all();
      Store.update(mm.id, d => {
        d.days = d.days || {};
        const used = new Set(Object.values(d.days).flatMap(x => [x.lunch, x.dinner]).filter(Boolean));
        for (let i = 0; i < 7; i++) for (const k of ['lunch', 'dinner']) {
          d.days[i] = d.days[i] || {};
          if (d.days[i][k]) continue;
          const cand = pool.filter(r => !used.has(r.name));
          const pick = (cand.length ? cand : pool)[Math.floor(Math.random() * (cand.length || pool.length))];
          d.days[i][k] = pick.name; used.add(pick.name);
        }
      });
    };
    el.querySelector('[data-shop]').onclick = () => {
      const mm = getMenu(menuWeek, false);
      const dishes = mm ? Object.values(mm.data.days || {}).flatMap(x => [x.lunch, x.dinner]).filter(Boolean) : [];
      if (!dishes.length) { U.toast(t('Add some dishes to the menu first.')); return; }
      const ings = []; const unknown = [];
      dishes.forEach(dn => { const r = Recipes.byName(dn); if (r) ings.push(...r.ing); else unknown.push(dn); });
      const list = shoppingList(t('Shopping · week of {d}', { d: U.fmtDate(menuWeek, { day: 'numeric', month: 'short' }) }));
      addIngredients(list, ings);
      if (unknown.length) Store.update(list.id, d => { unknown.forEach(u => d.rows.push({ id: U.uid(), text: t('For “{dish}”: …', { dish: u }), done: false })); });
      U.toast(t('Shopping list ready'), { label: t('Open'), run: () => { location.hash = 'lists'; } });
    };
    el.querySelector('[data-print-menu]').onclick = () => { window.printPreset = { kind: 'menu', week: menuWeek }; };
  }
};

V.food = {
  title: () => t('Food ideas'),
  sub: () => t("Basic recipes for the days you don't know what to cook"),
  render(el) {
    const { esc, icon } = U;
    const all = Recipes.all();
    const tags = [...new Set(all.flatMap(r => r.tags || []))];
    const q = foodQuery.toLowerCase();
    const list = all.filter(r => (!foodTag || (r.tags || []).includes(foodTag)) && (!q || r.name.toLowerCase().includes(q) || r.ing.some(i => i.toLowerCase().includes(q))));
    el.innerHTML = `
      <div class="toolbar">
        <button class="btn pri" data-pick>${icon('dice')}${esc(t('Pick for me'))}</button>
        <input class="i" style="max-width:260px" id="fq" placeholder="${esc(t('Search a dish or ingredient'))}" value="${esc(foodQuery)}">
        <span class="sp"></span><button class="btn" data-new-r>${icon('plus')}${esc(t('My recipe'))}</button>
      </div>
      <div class="chips" style="margin-bottom:14px"><button class="btn ${foodTag ? '' : 'pri'}" data-tag="">${esc(t('All'))}</button>${tags.map(tg => `<button class="btn ${foodTag === tg ? 'pri' : ''}" data-tag="${esc(tg)}">${esc(t(tg))}</button>`).join('')}</div>
      <div class="grid">${list.map(r => recipeCard(r)).join('') || `<div class="empty"><b>${esc(t('No match'))}</b></div>`}</div>`;
    el.querySelector('#fq').oninput = U.debounce((e) => { foodQuery = e.target.value; V.food.render(el); const f = el.querySelector('#fq'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }, 250);
    el.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { foodTag = b.dataset.tag; V.food.render(el); });
    el.querySelector('[data-pick]').onclick = () => {
      const r = list[Math.floor(Math.random() * list.length)] || all[0];
      const card = el.querySelector(`[data-recipe="${CSS.escape(r.id)}"]`);
      if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.querySelector('details').open = true; card.animate([{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 500 }); }
    };
    el.querySelector('[data-new-r]').onclick = () => editRecipe(null);
    el.querySelectorAll('[data-to-menu]').forEach(b => b.onclick = () => toMenu(all.find(r => r.id === b.dataset.toMenu)));
    el.querySelectorAll('[data-to-shop]').forEach(b => b.onclick = () => {
      const r = all.find(x => x.id === b.dataset.toShop);
      const lists = Store.all('list').filter(l => l.data.type === 'shopping' && Store.canEdit(l));
      const target = lists[0] || shoppingList(t('Shopping'));
      addIngredients(target, r.ing);
      U.toast(t('Ingredients added to “{l}”', { l: target.title }));
    });
    el.querySelectorAll('[data-edit-rec]').forEach(b => b.onclick = () => editRecipe(Store.get(b.dataset.editRec)));
  }
};
function recipeCard(r) {
  const { esc, icon } = U;
  return `<div class="card recipe-card tape" style="--c:var(--sun)" data-recipe="${esc(r.id)}">
    <h3>${esc(r.name)}<span class="sp"></span>${r.item ? UI.shareBadge(r.item) : ''}</h3>
    <div class="meta">${r.time ? `<span class="pill">${esc(t('{n} min', { n: r.time }))}</span>` : ''}${r.serves ? `<span class="pill">${esc(tn(+r.serves, 'serving', 'servings'))}</span>` : ''}${(r.tags || []).map(tg => `<span class="pill">${esc(t(tg))}</span>`).join('')}</div>
    <details><summary>${esc(t('Ingredients and steps'))}</summary><ul>${r.ing.map(i => `<li>${esc(i)}</li>`).join('')}</ul><ol style="margin-top:8px">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>
    <div class="row" style="margin-top:auto"><button class="btn" data-to-menu="${esc(r.id)}">${esc(t('Add to menu'))}</button><button class="icon-btn" data-to-shop="${esc(r.id)}" title="${esc(t('Add ingredients to shopping list'))}">${icon('cart')}</button>
      ${r.item ? `<span class="sp"></span>${Store.canEdit(r.item) ? `<button class="icon-btn" data-edit-rec="${esc(r.id)}">${icon('edit')}</button>` : ''}${Store.mine(r.item) ? UI.shareBtn(r.item) : ''}${UI.delBtn(r.item)}` : ''}</div></div>`;
}
function toMenu(r) {
  const { esc } = U;
  const ws = menuWeek || U.iso(U.weekStart());
  U.modal(`<h2>${esc(t('Add “{dish}” to the menu', { dish: r.name }))}</h2><form class="stack" id="tm">
    <div class="fgrid"><label class="f">${esc(t('Day'))}<select class="i" name="day">${U.dowLong().map((d, i) => `<option value="${i}" ${i === (new Date().getDay() + 6) % 7 ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
    <label class="f">${esc(t('Meal'))}<select class="i" name="meal"><option value="lunch">${esc(t('Lunch'))}</option><option value="dinner" selected>${esc(t('Dinner'))}</option></select></label></div>
    <label class="choice"><input type="checkbox" name="shop" checked>${esc(t('Also add the ingredients to the shopping list'))}</label>
    <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Add'))}</button></div></form>`, (c) => {
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('#tm').onsubmit = (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const m = getMenu(ws, true);
      Store.update(m.id, d => { d.days = d.days || {}; const k = f.get('day'); d.days[k] = d.days[k] || {}; d.days[k][f.get('meal')] = r.name; });
      if (f.get('shop')) addIngredients(shoppingList(t('Shopping · week of {d}', { d: U.fmtDate(ws, { day: 'numeric', month: 'short' }) })), r.ing);
      U.closeModal(); U.toast(t('Added to the menu'));
    };
  });
}
function editRecipe(it) {
  const { esc } = U; const d = it ? it.data : {};
  U.modal(`<h2>${esc(it ? t('Edit recipe') : t('My recipe'))}</h2><form class="stack" id="rcf">
    <label class="f">${esc(t('Name'))}<input class="i" name="title" required maxlength="100" value="${esc(it ? it.title : '')}"></label>
    <div class="fgrid"><label class="f">${esc(t('Minutes'))}<input class="i" type="number" name="time" min="1" max="999" value="${esc(d.time || '')}"></label>
    <label class="f">${esc(t('Servings'))}<input class="i" type="number" name="serves" min="1" max="50" value="${esc(d.serves || '')}"></label>
    <label class="f">${esc(t('Tags (comma separated)'))}<input class="i" name="tags" value="${esc((d.tags || []).join(', '))}"></label></div>
    <label class="f">${esc(t('Ingredients (one per line)'))}<textarea class="i" name="ing" rows="6">${esc((d.ing || []).join('\n'))}</textarea></label>
    <label class="f">${esc(t('Steps (one per line)'))}<textarea class="i" name="steps" rows="6">${esc((d.steps || []).join('\n'))}</textarea></label>
    <div class="row end"><button type="button" class="btn" data-x>${esc(t('Cancel'))}</button><button class="btn pri">${esc(t('Save'))}</button></div></form>`, (c) => {
    c.querySelector('[data-x]').onclick = U.closeModal;
    c.querySelector('#rcf').onsubmit = (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const lines = (k) => String(f.get(k) || '').split('\n').map(s => s.trim()).filter(Boolean);
      const data = { time: Number(f.get('time')) || '', serves: Number(f.get('serves')) || '', tags: String(f.get('tags') || '').split(',').map(s => s.trim()).filter(Boolean), ing: lines('ing'), steps: lines('steps') };
      if (it) Store.update(it.id, { title: f.get('title'), data }); else Store.create('recipe', f.get('title'), data);
      U.closeModal();
    };
  });
}
