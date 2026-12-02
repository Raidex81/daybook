// Languages: English (source text), Portuguese (Portugal) and Czech.
// Every UI string is written in English and passed through t(); the PT and CS
// dictionaries live in i18n-pt.js and i18n-cs.js, keyed by the English text.
'use strict';
window.I18N = {
  LANGS: [
    { id: 'en', label: 'English', locale: 'en-GB' },
    { id: 'pt', label: 'Português', locale: 'pt-PT' },
    { id: 'cs', label: 'Čeština', locale: 'cs-CZ' }
  ],
  dict: { en: {} },      // filled by the language files
  content: {},           // translated recipes / checklists per language
  lang: 'en'
};

window.t = function t(text, vars) {
  const d = I18N.dict[I18N.lang] || {};
  let s = d[text] || text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
};
// Plural helper: tn(n, 'item', 'items') looks up "{n} item" / "{n} items".
// Czech has a third form for 2–4, looked up as "{n} items|few".
window.tn = function tn(n, one, many) {
  if (n === 1) return t('{n} ' + one, { n });
  if (I18N.lang === 'cs' && n >= 2 && n <= 4) {
    const few = (I18N.dict.cs || {})['{n} ' + many + '|few'];
    if (few) return few.replace('{n}', n);
  }
  return t('{n} ' + many, { n });
};
I18N.locale = () => (I18N.LANGS.find(l => l.id === I18N.lang) || I18N.LANGS[0]).locale;
I18N.detect = () => {
  const n = (navigator.language || 'en').toLowerCase();
  if (n.startsWith('pt')) return 'pt';
  if (n.startsWith('cs') || n.startsWith('sk')) return 'cs';
  return 'en';
};
