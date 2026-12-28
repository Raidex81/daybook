// Builds Yliop for the phone into docs/app/ (served by GitHub Pages at
// https://raidex81.github.io/daybook/app/). Same code as the PC app (src/), plus mobile/:
// bridge.js (browser storage, encrypted), mobile.css / mobile.js (phone layout), sw.js, icons.
// Run: node scripts/build-mobile.mjs   (the "Phone app" workflow runs it on every push to main).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'docs', 'app');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const cfg = fs.readFileSync(path.join(root, 'src/js/config.js'), 'utf8');
const supa = (cfg.match(/SUPABASE_URL:\s*'(https:\/\/[a-z0-9]+\.supabase\.co)'/) || [])[1];
if (!supa) throw new Error('SUPABASE_URL not found in src/js/config.js');

fs.rmSync(out, { recursive: true, force: true });
for (const d of ['css', 'js', 'icons']) fs.mkdirSync(path.join(out, d), { recursive: true });
const files = [];
const put = (rel, data) => { fs.writeFileSync(path.join(out, rel), data); files.push(rel); };
const read = (rel) => fs.readFileSync(path.join(root, rel));

put('css/app.css', read('src/css/app.css'));
put('css/mobile.css', read('mobile/mobile.css'));
const skip = new Set(['widget.js']); // the desktop widget
for (const f of fs.readdirSync(path.join(root, 'src/js')).filter(f => f.endsWith('.js') && !skip.has(f)).sort()) put('js/' + f, read('src/js/' + f));
put('js/mobile.js', read('mobile/mobile.js'));
for (const f of fs.readdirSync(path.join(root, 'mobile/icons'))) put('icons/' + f, read('mobile/icons/' + f));

// index.html: the PC page + phone bits, with a tight Content Security Policy
let html = read('src/index.html').toString();
const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ${supa} ${supa.replace('https', 'wss')}; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; manifest-src 'self'; worker-src 'self'; frame-src 'none'`;
html = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/, `<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="no-referrer">`);
html = html.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
html = html.replace('<link rel="stylesheet" href="css/app.css">', [
  '<link rel="stylesheet" href="css/app.css">', '<link rel="stylesheet" href="css/mobile.css">',
  '<link rel="manifest" href="manifest.webmanifest">', '<meta name="theme-color" content="#0b1230">',
  '<meta name="mobile-web-app-capable" content="yes">', '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">', '<meta name="apple-mobile-web-app-title" content="Yliop">',
  '<link rel="icon" href="icons/icon-192.png">', '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">'].join('\n'));
html = html.replace('<script src="js/config.js"></script>', '<script src="js/bridge.js"></script>\n<script src="js/config.js"></script>');
html = html.replace('<script src="js/app.js"></script>', '<script src="js/app.js"></script>\n<script src="js/mobile.js"></script>');
for (const need of ['bridge.js', 'mobile.js', 'mobile.css', 'manifest.webmanifest', 'Content-Security-Policy']) if (!html.includes(need)) throw new Error('index.html: could not add ' + need);
put('index.html', html);

put('manifest.webmanifest', JSON.stringify({
  name: 'Yliop — Your life in one place', short_name: 'Yliop', id: './', start_url: './#today', scope: './', display: 'standalone',
  orientation: 'any', background_color: '#0b1230', theme_color: '#0b1230', lang: 'pt-PT',
  icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
}, null, 1));

// version = app version + a short fingerprint of every file (a new fingerprint = an update for phones)
const h = crypto.createHash('sha256');
for (const f of files.slice().sort()) h.update(f).update(fs.readFileSync(path.join(out, f)));
const bridge = read('mobile/bridge.js').toString();
h.update(bridge); h.update(read('mobile/sw.js'));
const version = `${pkg.version}-${h.digest('hex').slice(0, 8)}`;
put('js/bridge.js', bridge.replace("'__VERSION__'", JSON.stringify(version)));
const shell = ['./', ...files.filter(f => f !== 'index.html')];
put('sw.js', read('mobile/sw.js').toString().replace("'__VERSION__'", JSON.stringify(version)).replace('__SHELL__', JSON.stringify(shell)));
fs.writeFileSync(path.join(root, 'docs', '.nojekyll'), '');
console.log(`Yliop phone app ${version}: ${files.length} files in docs/app`);
