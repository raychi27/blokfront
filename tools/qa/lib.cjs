// Gedeelde hulpcode voor de QA-scripts: start een eigen webserver voor de repo,
// opent de game in headless Chromium (Playwright) en verzamelt fouten uit de pagina.
// Verandert niets aan de game zelf.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
// software-WebGL zodat het ook zonder grafische kaart werkt
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

// --naam waarde  /  --vlag  →  { naam: 'waarde', vlag: true }
function args() {
  const out = {}, a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); if (a[i + 1] !== undefined && !a[i + 1].startsWith('--')) out[k] = a[++i]; else out[k] = true; }
  return out;
}
const list = v => (typeof v === 'string' ? v.split(',').map(s => s.trim()).filter(Boolean) : null);

function serve() {
  return new Promise(resolve => {
    const s = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u);
      if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
    });
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
}

// Opent de game en wacht tot het hoofdmenu klaar is. Geeft { page, errors, ev, shot, close } terug.
async function open(opts = {}) {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright ontbreekt. Installeer met: npm i -D playwright && npx playwright install chromium'); process.exit(2); }
  const server = await serve(), port = server.address().port;
  const browser = await chromium.launch({ args: GL_ARGS });
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1000, height: 640 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGINAFOUT: ' + e.message + (e.stack ? ' | ' + e.stack.split('\n').slice(1, 3).join(' | ') : '')));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction(() => window.__bf && window.__bf.G.state === 'menu', null, { timeout: 180000 });
  const outDir = opts.outDir || path.join(os.tmpdir(), 'blokfront-qa');
  fs.mkdirSync(outDir, { recursive: true });
  return {
    page, errors, outDir,
    ev: (f, a) => page.evaluate(f, a),
    // screenshot buiten de repo (standaard in de tijdelijke map)
    shot: async name => { const p = path.join(outDir, name + '.png'); await page.waitForTimeout(250); await page.screenshot({ path: p }); return p; },
    close: async () => { await browser.close(); server.close(); },
  };
}

module.exports = { open, args, list, ROOT };
