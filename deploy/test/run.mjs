// Prueba la capa contra un server.cjs falso que imita el HTML vivo.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '../package');
const fails = [];
const check = (cond, msg) => {
  if (!cond) { fails.push(msg); console.log('FAIL', msg); }
  else console.log('OK', msg);
};

function nodeCheck(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--check', file], { stdio: 'inherit' });
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('node --check ' + file)));
  });
}

function startCollector() {
  const hits = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      hits.push(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      res.writeHead(204);
      res.end();
    });
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, hits, port: server.address().port }));
  });
}

function startApp(dir, env) {
  const child = spawn(process.execPath, ['app.cjs'], {
    cwd: dir,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', c => { log += c; });
  child.stderr.on('data', c => { log += c; });
  return { child, log: () => log };
}

function waitFor(port) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get({ hostname: '127.0.0.1', port, path: '/api/ping', timeout: 500 }, res => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - started > 8000) reject(new Error('el stub no arrancó'));
        else setTimeout(tick, 100);
      });
    };
    tick();
  });
}

async function fetchRaw(port, urlPath, { host, ua, method = 'GET', cookie, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: urlPath,
      method,
      headers: {
        Host: host || `127.0.0.1:${port}`,
        ...(ua ? { 'User-Agent': ua } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function makeHome(dir, port, extraEnv) {
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(path.join(pkg, 'seo-layer.cjs'), path.join(dir, 'seo-layer.cjs'));
  fs.cpSync(path.join(pkg, 'app.cjs'), path.join(dir, 'app.cjs'));
  fs.cpSync(path.join(pkg, 'seo-pages'), path.join(dir, 'seo-pages'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'fixture.html'), '<!doctype html><html><head><script type="module" src="/assets/index-nVYvMmVn-p1125e.js"></script></head><body><div id="root"></div>LIVE</body></html>');
  fs.writeFileSync(path.join(dir, 'server.cjs'), `
const http = require('http');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'fixture.html'), 'utf8');
http.createServer((req, res) => {
  const url = req.url || '/';
  if (url.startsWith('/api/onboarding') && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'biz-1', name: 'Demo' }));
    return;
  }
  if (url.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ passthrough: true, url }));
    return;
  }
  if (url.startsWith('/assets/')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('live-asset ' + url);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}).listen(${port}, '127.0.0.1');
`);
  return startApp(dir, { PORT: String(port), ...extraEnv });
}

const pages = ['/', '/punto-de-venta', '/catalogo-digital', '/tienda-online', '/inventario', '/cobros-yape-plin', '/fidelizacion', '/bodegas', '/minimarkets', '/restaurantes', '/ferreterias', '/tiendas-de-ropa', '/precios', '/blog', '/blog/control-de-ventas-bodega', '/blog/catalogo-digital-whatsapp', '/blog/como-cobrar-con-yape-y-plin'];

await nodeCheck(path.join(pkg, 'seo-layer.cjs'));
await nodeCheck(path.join(pkg, 'app.cjs'));
if (!fs.existsSync(path.join(pkg, 'seo-pages', 'manifest.json'))) {
  console.error('Falta deploy/package/seo-pages. Corre tsx scripts/build-seo-pages.ts');
  process.exit(1);
}

const collector = await startCollector();
const port = 4591;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wow-seo-'));
const app = makeHome(dir, port, {
  GA4_API_SECRET: 'test-secret',
  GA4_MP_HOST: '127.0.0.1',
  GA4_MP_PORT: String(collector.port),
});
try {
  await waitFor(port);
  const googlebot = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
  for (const page of pages) {
    for (const ua of [undefined, googlebot]) {
      const res = await fetchRaw(port, page, { ua });
      const label = page + (ua ? ' bot' : '');
      check(res.status === 200, `${label} status ${res.status}`);
      check(/<h1[\s>]/.test(res.body), `${label} h1`);
      check(res.body.includes('<title>') && res.body.includes('WowSmart'), `${label} title`);
      check(res.body.includes('rel="canonical"'), `${label} canonical`);
      check(!res.body.includes('index-nVYvMmVn'), `${label} no carga el bundle vivo`);
      check(!res.body.includes('type="module"'), `${label} sin module del SPA`);
      check(res.body.includes('/seo-assets/seo-marketing-'), `${label} css propio`);
      check(res.body.includes('G-0PTWGNZ7EH'), `${label} gtag`);
    }
  }
  const css = await fetchRaw(port, JSON.parse(fs.readFileSync(path.join(pkg, 'seo-pages/manifest.json'), 'utf8')).css);
  check(css.status === 200 && css.body.includes('{'), 'css seo-assets');

  const reg = await fetchRaw(port, '/registro?utm_source=google&utm_campaign=pos');
  check(reg.status === 301 && reg.headers.location === '/auth?utm_source=google&utm_campaign=pos&mode=register&trial=true', 'registro 301 ' + reg.headers.location);
  const login = await fetchRaw(port, '/login?utm_source=tiktok');
  check(login.status === 301 && login.headers.location === '/auth?utm_source=tiktok', 'login 301');
  const demo = await fetchRaw(port, '/demo?utm_medium=cpc');
  check(demo.status === 301 && demo.headers.location === '/c/lux-1784674673216?utm_medium=cpc', 'demo 301 ' + demo.headers.location);
  const www = await fetchRaw(port, '/bodegas?utm_source=ads', { host: 'www.wow-smart.com' });
  check(www.status === 301 && www.headers.location === 'https://wow-smart.com/bodegas?utm_source=ads', 'www 301 ' + www.headers.location);

  const auth = await fetchRaw(port, '/auth');
  check(auth.status === 200 && auth.body.includes('index-nVYvMmVn-p1125e.js'), 'auth pasa al SPA vivo');
  check(String(auth.headers['x-robots-tag'] || '').includes('noindex'), 'auth noindex ' + auth.headers['x-robots-tag']);
  const dash = await fetchRaw(port, '/dashboard');
  check(String(dash.headers['x-robots-tag'] || '').includes('noindex'), 'dashboard noindex');
  const checkout = await fetchRaw(port, '/checkout/negocio');
  check(String(checkout.headers['x-robots-tag'] || '').includes('noindex') && checkout.body.includes('LIVE'), 'checkout noindex y pass-through');

  const api = await fetchRaw(port, '/api/ping');
  check(api.status === 200 && api.body.includes('"passthrough":true') && !api.headers['x-robots-tag'], 'api pass-through');
  const asset = await fetchRaw(port, '/assets/index-nVYvMmVn-p1125e.js');
  check(asset.status === 200 && asset.body.startsWith('live-asset '), 'assets pass-through');

  const site = await fetchRaw(port, '/sitemap.xml');
  check(site.status === 200 && site.body.includes('https://wow-smart.com/bodegas') && !site.body.includes('/auth'), 'sitemap');
  const robots = await fetchRaw(port, '/robots.txt');
  check(robots.body.includes('Sitemap: https://wow-smart.com/sitemap.xml'), 'robots');

  const onboard = await fetchRaw(port, '/api/onboarding', {
    method: 'POST',
    cookie: '_ga=GA1.1.111.222',
    body: '{}',
  });
  check(onboard.status === 200 && onboard.body.includes('biz-1'), 'onboarding pass-through');
  await new Promise(r => setTimeout(r, 300));
  const again = await fetchRaw(port, '/api/onboarding', {
    method: 'POST',
    cookie: '_ga=GA1.1.111.222',
    body: '{}',
  });
  check(again.status === 200, 'segundo onboarding');
  await new Promise(r => setTimeout(r, 300));
  check(collector.hits.length === 1 && collector.hits[0].events[0].name === 'trial_activated', 'trial_activated una vez por id (' + collector.hits.length + ')');
  check(collector.hits[0].client_id === '111.222', 'client_id desde _ga');
} finally {
  app.child.kill('SIGTERM');
  collector.server.close();
}

const offDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wow-seo-off-'));
const offPort = 4592;
const off = makeHome(offDir, offPort, { SEO_LAYER: 'off' });
try {
  await waitFor(offPort);
  const home = await fetchRaw(offPort, '/');
  check(home.body.includes('index-nVYvMmVn-p1125e.js') && home.body.includes('LIVE'), 'kill switch sirve el SPA');
  const reg = await fetchRaw(offPort, '/registro');
  check(reg.status === 200 && reg.body.includes('LIVE'), 'kill switch no redirige /registro');
} finally {
  off.child.kill('SIGTERM');
}

const fakeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wow-home-'));
fs.mkdirSync(path.join(fakeRoot, 'dist'), { recursive: true });
fs.writeFileSync(path.join(fakeRoot, 'dist/index.html'), '<script src="/assets/index-OTRO.js"></script>');
fs.writeFileSync(path.join(fakeRoot, 'app.cjs'), 'original-app');
const refuse = spawn('bash', [path.join(pkg, 'deploy/apply-seo.sh')], { env: { ...process.env, WOWsmart_ROOT: fakeRoot, HOME: '/tmp' } });
const refuseCode = await new Promise(resolve => refuse.on('exit', resolve));
check(refuseCode === 1, 'apply se niega si el index no es p1125e');

fs.writeFileSync(path.join(fakeRoot, 'dist/index.html'), '<script src="/assets/index-nVYvMmVn-p1125e.js"></script>');
const apply = spawn('bash', [path.join(pkg, 'deploy/apply-seo.sh')], { env: { ...process.env, WOWsmart_ROOT: fakeRoot, HOME: '/tmp' } });
const applyCode = await new Promise(resolve => apply.on('exit', resolve));
check(applyCode === 0, 'apply copia la capa');
check(fs.existsSync(path.join(fakeRoot, 'seo-layer.cjs')) && fs.readFileSync(path.join(fakeRoot, 'app.cjs'), 'utf8').includes('seo-layer'), 'app.cjs nuevo');
check(fs.readdirSync(fakeRoot).some(name => name.startsWith('app.cjs.pre-seo-')), 'backup de app.cjs');
check(!fs.existsSync(path.join(fakeRoot, 'server.cjs')), 'apply no crea server.cjs');
const revert = spawn('bash', [path.join(pkg, 'deploy/revert-seo.sh')], { env: { ...process.env, WOWsmart_ROOT: fakeRoot, HOME: '/tmp' } });
const revertCode = await new Promise(resolve => revert.on('exit', resolve));
check(revertCode === 0 && fs.readFileSync(path.join(fakeRoot, 'app.cjs'), 'utf8') === 'original-app', 'revert restaura app.cjs');
check(!fs.existsSync(path.join(fakeRoot, 'seo-layer.cjs')) && !fs.existsSync(path.join(fakeRoot, 'seo-pages')), 'revert borra la capa');

if (fails.length) {
  console.log('\nFAILS', fails.length);
  process.exit(1);
}
console.log('\nTodo bien');
