// Sticker pack: colours, icons, banners and labels drawn as SVG with transparent backgrounds.
// They can be placed on Notes pages here, or saved as PNG files for any notes app (GoodNotes, OneNote, Notability...).
'use strict';
window.Stickers = (() => {
  const P = ['#ef6351', '#f2b134', '#5aa469', '#2b8a87', '#5b8def', '#9b6bcc', '#e86aa6', '#3b3f55'];
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(Math.min(255, Math.max(0, v * f)))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
  const xml = (s) => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const curSym = () => { try { return (0).toLocaleString('en', { style: 'currency', currency: Store.settings().currency, maximumFractionDigits: 0 }).replace(/[\d\s.,]/g, '') || '€'; } catch { return '€'; } };
  const FONT = "Segoe Print, Noteworthy, Bradley Hand, Comic Sans MS, cursive";

  const ICONS = {
    heart: (c) => `<path d="M60 100 22 62a22 22 0 0 1 38-30 22 22 0 0 1 38 30z" fill="${c}"/><path d="M38 44a10 10 0 0 1 12-6" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7"/>`,
    star: (c) => `<path d="m60 14 13 28 31 4-23 21 6 31-27-15-27 15 6-31-23-21 31-4z" fill="${c}" stroke="${shade(c, .8)}" stroke-width="4" stroke-linejoin="round"/>`,
    sun: (c) => `<g stroke="${c}" stroke-width="7" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="60" y1="14" x2="60" y2="26" transform="rotate(${a} 60 60)"/>`).join('')}</g><circle cx="60" cy="60" r="24" fill="${c}"/>`,
    moon: (c) => `<path d="M76 18a42 42 0 1 0 26 60A34 34 0 0 1 76 18z" fill="${c}"/><circle cx="52" cy="58" r="5" fill="${shade(c, .85)}"/><circle cx="66" cy="80" r="3.5" fill="${shade(c, .85)}"/>`,
    cloud: (c) => `<path d="M32 88a20 20 0 0 1 2-40 26 26 0 0 1 50-6 22 22 0 0 1 4 46z" fill="${c}" stroke="${shade(c, .8)}" stroke-width="4"/>`,
    coffee: (c) => `<path d="M26 44h56v26a26 26 0 0 1-26 26h-4a26 26 0 0 1-26-26z" fill="${c}"/><path d="M82 52h6a12 12 0 0 1 0 24h-8" stroke="${c}" stroke-width="7" fill="none"/><path d="M44 18c-4 6 4 10 0 16M58 18c-4 6 4 10 0 16" stroke="${shade(c, .7)}" stroke-width="4" stroke-linecap="round" fill="none"/>`,
    home: (c) => `<path d="M18 58 60 22l42 36" stroke="${shade(c, .75)}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M30 54v44h60V54L60 30z" fill="${c}"/><rect x="52" y="70" width="16" height="28" rx="3" fill="#fff" opacity=".85"/>`,
    cart: (c) => `<path d="M14 26h14l12 50h48l10-36H34" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="46" cy="94" r="8" fill="${c}"/><circle cx="82" cy="94" r="8" fill="${c}"/>`,
    book: (c) => `<path d="M16 28c16-6 30-4 44 6 14-10 28-12 44-6v66c-16-6-30-4-44 6-14-10-28-12-44-6z" fill="${c}"/><path d="M60 34v66" stroke="#fff" stroke-width="4" opacity=".8"/>`,
    cake: (c) => `<rect x="22" y="56" width="76" height="42" rx="8" fill="${c}"/><path d="M22 70c10 8 18-8 26 0s16-8 26 0 16-8 24 0" stroke="#fff" stroke-width="5" fill="none"/><rect x="56" y="32" width="8" height="24" rx="3" fill="${shade(c, .7)}"/><path d="M60 16c6 6 6 12 0 14-6-2-6-8 0-14z" fill="#f2b134"/>`,
    plane: (c) => `<path d="M14 66 104 26 84 98 62 74 44 92V70z" fill="${c}" stroke="${shade(c, .75)}" stroke-width="4" stroke-linejoin="round"/>`,
    leaf: (c) => `<path d="M24 96C24 46 54 20 100 20c0 50-26 78-76 76z" fill="${c}"/><path d="M28 92 78 42" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>`,
    check: (c) => `<circle cx="60" cy="60" r="44" fill="${c}"/><path d="m40 61 14 14 28-30" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    bell: (c) => `<path d="M30 82V58a30 30 0 0 1 60 0v24l8 8H22z" fill="${c}"/><circle cx="60" cy="98" r="9" fill="${shade(c, .75)}"/>`,
    coin: (c) => `<circle cx="60" cy="60" r="42" fill="${c}" stroke="${shade(c, .8)}" stroke-width="6"/><text x="60" y="78" text-anchor="middle" font-size="50" font-weight="700" font-family="Arial" fill="#fff">${xml(curSym())}</text>`,
    gym: (c) => `<rect x="14" y="44" width="14" height="32" rx="4" fill="${c}"/><rect x="92" y="44" width="14" height="32" rx="4" fill="${c}"/><rect x="28" y="52" width="10" height="16" rx="3" fill="${shade(c, .75)}"/><rect x="82" y="52" width="10" height="16" rx="3" fill="${shade(c, .75)}"/><rect x="38" y="56" width="44" height="8" rx="3" fill="${shade(c, .6)}"/>`,
    pin: (c) => `<path d="M60 104S28 70 28 48a32 32 0 0 1 64 0c0 22-32 56-32 56z" fill="${c}"/><circle cx="60" cy="48" r="12" fill="#fff"/>`,
    flower: (c) => `${[0, 72, 144, 216, 288].map(a => `<ellipse cx="60" cy="34" rx="16" ry="22" fill="${c}" transform="rotate(${a} 60 60)"/>`).join('')}<circle cx="60" cy="60" r="14" fill="#f2b134"/>`
  };
  const ICON_COLOR = { heart: 0, star: 1, sun: 1, moon: 5, cloud: 4, coffee: 7, home: 3, cart: 2, book: 4, cake: 6, plane: 4, leaf: 2, check: 2, bell: 1, coin: 1, gym: 7, pin: 0, flower: 6 };

  function tape(c, i) {
    const pat = i % 3 === 0 ? `<g opacity=".35" fill="#fff">${Array.from({ length: 9 }, (_, k) => `<circle cx="${14 + k * 24}" cy="${20 + (k % 2) * 16}" r="5"/>`).join('')}</g>`
      : i % 3 === 1 ? `<g opacity=".3" stroke="#fff" stroke-width="6">${Array.from({ length: 12 }, (_, k) => `<line x1="${k * 22}" y1="0" x2="${k * 22 - 18}" y2="56"/>`).join('')}</g>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 56"><clipPath id="tp${i}"><path d="M4 6 10 2 16 6 22 2 28 6H192l6-4 6 4 6-4 6 4v44l-6 4-6-4-6 4-6-4H28l-6 4-6-4-6 4-6-4z"/></clipPath><g clip-path="url(#tp${i})"><rect width="220" height="56" fill="${c}" opacity=".88"/>${pat}</g></svg>`;
  }
  const dot = (c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="${c}"/><circle cx="30" cy="28" r="8" fill="#fff" opacity=".35"/></svg>`;
  const iconSvg = (name, c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${ICONS[name](c)}</svg>`;
  function banner(text, c) {
    const w = Math.max(220, 40 + text.length * 17);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w + 40} 76"><path d="M0 18h34v44H0l12-22z" fill="${shade(c, .72)}"/><path d="M${w + 40} 18h-34v44h34l-12-22z" fill="${shade(c, .72)}"/><rect x="20" y="8" width="${w}" height="48" rx="4" fill="${c}"/><path d="M20 56l14 10V56zM${w + 20} 56l-14 10V56z" fill="${shade(c, .55)}"/><text x="${w / 2 + 20}" y="41" text-anchor="middle" font-size="25" font-weight="700" font-family="${FONT}" fill="#fff">${xml(text)}</text></svg>`;
  }
  function label(text, c) {
    const w = Math.max(120, 54 + text.length * 13);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 52"><path d="M18 4h${w - 22}a4 4 0 0 1 4 4v36a4 4 0 0 1-4 4H18L2 26z" fill="${c}"/><circle cx="20" cy="26" r="5" fill="#fff"/><text x="${(w + 30) / 2}" y="33" text-anchor="middle" font-size="19" font-weight="700" font-family="Segoe UI, Helvetica, Arial, sans-serif" fill="#fff">${xml(text)}</text></svg>`;
  }

  // The whole pack, built for the current language and name.
  function pack() {
    const s = Store.settings();
    const name = s.name || '';
    const out = [];
    P.forEach((c, i) => out.push({ id: 'tape-' + i, group: 'Colours', svg: tape(c, i) }));
    P.forEach((c, i) => out.push({ id: 'dot-' + i, group: 'Colours', svg: dot(c) }));
    Object.keys(ICONS).forEach(k => out.push({ id: 'icon-' + k, group: 'Icons', svg: iconSvg(k, P[ICON_COLOR[k]]) }));
    const banners = [t('Today'), t('This week'), t('Goals'), t("Don't forget"), t('Menu'), t('Shopping'), t('Budget'), t('Happy birthday!')];
    if (name) banners.unshift(t("{name}'s plans", { name }));
    banners.forEach((b, i) => out.push({ id: 'banner-' + i, group: 'Banners', svg: banner(b, P[i % P.length]) }));
    [t('Urgent'), t('Done!'), t('Bills'), t('Birthday'), t('School'), t('Travel'), t('Self-care'), t('Party'), t('Doctor'), t('Pay day')]
      .forEach((l, i) => out.push({ id: 'label-' + i, group: 'Labels', svg: label(l, P[(i + 3) % P.length]) }));
    return out;
  }
  const byId = (id) => pack().find(s => s.id === id);
  const dataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  // SVG → transparent PNG (base64) at a print-friendly size.
  function toPng(svg, height = 360) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const ratio = (img.naturalWidth || 120) / (img.naturalHeight || 120);
        const cv = document.createElement('canvas');
        cv.height = height; cv.width = Math.round(height * ratio);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/png').split(',')[1]);
      };
      img.onerror = reject;
      img.src = dataUrl(svg);
    });
  }
  return { pack, byId, dataUrl, toPng };
})();
