// Capa SEO delante del server.cjs que ya está en producción.
// No modifica ese archivo: envuelve http.Server para atender solo
// redirecciones, HTML estático, robots/sitemap y la cabecera noindex.
// Si SEO_LAYER=off o falta seo-pages/, no hace nada.
'use strict';

const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const ROOT = __dirname;
const PAGES_DIR = path.join(ROOT, 'seo-pages');
const DEMO_SLUG = 'lux-1784674673216';
const GA4_ID = 'G-0PTWGNZ7EH';
const ID_FILE = path.join(ROOT, 'tmp', 'seo-trial-activated-ids.json');

let manifest = null;
let active = false;

function refresh() {
  active = false;
  manifest = null;
  try {
    if (String(process.env.SEO_LAYER || '').toLowerCase() === 'off') return;
    const file = path.join(PAGES_DIR, 'manifest.json');
    if (!fs.existsSync(file) || !fs.existsSync(PAGES_DIR)) return;
    manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!manifest || !manifest.pages) return;
    active = true;
  } catch (err) {
    active = false;
    manifest = null;
  }
}

function splitUrl(req) {
  const raw = req.url || '/';
  const q = raw.indexOf('?');
  const pathname = decodeURIComponent(q === -1 ? raw : raw.slice(0, q));
  const search = q === -1 ? '' : raw.slice(q + 1);
  return { raw, pathname, search };
}

function normalize(pathname) {
  if (!pathname) return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.replace(/\/+$/, '') || '/';
  return pathname;
}

function redirect(res, status, location) {
  res.writeHead(status, { Location: location, 'Cache-Control': 'no-cache' });
  res.end();
}

function sendFile(req, res, file, type) {
  const body = fs.readFileSync(file);
  const headers = {
    'Content-Type': type,
    'Cache-Control': type.indexOf('text/html') === 0 || type.indexOf('xml') !== -1 || type.indexOf('plain') !== -1 ? 'no-cache' : 'public, max-age=604800',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': body.length,
  };
  res.writeHead(req.method === 'HEAD' ? 200 : 200, headers);
  if (req.method === 'HEAD') res.end();
  else res.end(body);
}

function contentType(file) {
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.xml')) return 'application/xml; charset=utf-8';
  if (file.endsWith('.txt')) return 'text/plain; charset=utf-8';
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.webp')) return 'image/webp';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

function safeAsset(urlPath) {
  const name = path.normalize(urlPath.replace(/^\/seo-assets\//, '')).replace(/^(\.\.(\/|\\|$))+/, '');
  const assets = path.resolve(PAGES_DIR, 'assets');
  const file = path.resolve(assets, name);
  if (file !== assets && !file.startsWith(assets + path.sep)) return null;
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  } catch (err) { return null; }
  return file;
}

function isPrivate(pathname) {
  return pathname === '/auth' || pathname.startsWith('/auth/')
    || pathname === '/dashboard' || pathname.startsWith('/dashboard/')
    || pathname === '/superadmin' || pathname.startsWith('/superadmin/')
    || pathname === '/checkout' || pathname.startsWith('/checkout/')
    || /^\/c\/[^/]+\/mis-puntos$/.test(pathname);
}

function clientIdFromCookie(req) {
  const cookie = String(req.headers.cookie || '');
  const match = cookie.match(/(?:^|;\s*)_ga=([^;]+)/);
  if (!match) return '';
  const parts = decodeURIComponent(match[1]).split('.');
  if (parts.length < 4) return '';
  return parts.slice(-2).join('.');
}

function rememberBusiness(id) {
  const key = String(id || '').trim();
  if (!key) return false;
  let ids = [];
  try { ids = JSON.parse(fs.readFileSync(ID_FILE, 'utf8')); } catch (err) { ids = []; }
  if (!Array.isArray(ids)) ids = [];
  if (ids.indexOf(key) !== -1) return true;
  ids.push(key);
  if (ids.length > 5000) ids = ids.slice(-5000);
  try {
    fs.mkdirSync(path.dirname(ID_FILE), { recursive: true });
    fs.writeFileSync(ID_FILE, JSON.stringify(ids));
  } catch (err) { /* si no se puede guardar, el proceso igual evita el duplicado en memoria */ }
  return false;
}

const seenThisProcess = new Set();

function fireTrial(req, businessId) {
  const secret = String(process.env.GA4_API_SECRET || '').trim();
  if (!secret) return;
  const clientId = clientIdFromCookie(req);
  if (!clientId) return;
  const id = String(businessId || '').trim();
  if (id) {
    if (seenThisProcess.has(id) || rememberBusiness(id)) return;
    seenThisProcess.add(id);
  }
  const body = JSON.stringify({
    client_id: clientId,
    events: [{
      name: 'trial_activated',
      params: {
        trial_days: 15,
        ...(id ? { business_id: id } : {}),
        engagement_time_msec: 1,
      },
    }],
  });
  const host = String(process.env.GA4_MP_HOST || 'www.google-analytics.com');
  const port = process.env.GA4_MP_PORT ? Number(process.env.GA4_MP_PORT) : (host === 'www.google-analytics.com' ? 443 : 80);
  const lib = port === 443 || process.env.GA4_MP_HTTPS === '1' ? https : http;
  const request = lib.request({
    hostname: host,
    port,
    path: '/mp/collect?measurement_id=' + encodeURIComponent(GA4_ID) + '&api_secret=' + encodeURIComponent(secret),
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  }, response => { response.resume(); });
  request.on('error', () => {});
  request.end(body);
}

function watchOnboarding(req, res) {
  if (res.__seoWatch) return;
  res.__seoWatch = true;
  const chunks = [];
  const origWrite = res.write;
  const origEnd = res.end;
  let fired = false;
  const push = (chunk, enc) => {
    try {
      if (chunk == null || typeof chunk === 'function') return;
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
    } catch (err) { /* no romper la respuesta */ }
  };
  res.write = function (chunk, enc, cb) {
    push(chunk, typeof enc === 'string' ? enc : undefined);
    return origWrite.apply(this, arguments);
  };
  res.end = function (chunk, enc, cb) {
    push(chunk, typeof enc === 'string' ? enc : undefined);
    const result = origEnd.apply(this, arguments);
    if (!fired) {
      fired = true;
      try {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          let businessId = '';
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            businessId = parsed && (parsed.id || (parsed.company && parsed.company.id)) || '';
          } catch (err) { businessId = ''; }
          fireTrial(req, businessId);
        }
      } catch (err) { /* la medición no puede tumbar el alta */ }
    }
    return result;
  };
}

function handle(req, res) {
  refresh();
  if (!active || (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST')) return false;
  const url = splitUrl(req);
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();

  if (host === 'www.wow-smart.com' && (req.method === 'GET' || req.method === 'HEAD')) {
    redirect(res, 301, 'https://wow-smart.com' + url.raw);
    return true;
  }

  const pathOnly = url.pathname;
  const bare = normalize(pathOnly);
  if ((req.method === 'GET' || req.method === 'HEAD') && pathOnly.length > 1 && pathOnly.endsWith('/') && manifest.pages[bare]) {
    redirect(res, 301, bare + (url.search ? '?' + url.search : ''));
    return true;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const params = new URLSearchParams(url.search);
    const aliasesRegistro = pathOnly === '/registro' || pathOnly === '/registro/' || pathOnly === '/registrate';
    const aliasesLogin = pathOnly === '/login' || pathOnly === '/login/' || pathOnly === '/ingresar';
    const aliasesDemo = pathOnly === '/demo' || pathOnly === '/demo/';
    if (aliasesRegistro) {
      params.set('mode', 'register');
      params.set('trial', 'true');
      redirect(res, 301, '/auth?' + params.toString());
      return true;
    }
    if (aliasesLogin) {
      const qs = params.toString();
      redirect(res, 301, qs ? '/auth?' + qs : '/auth');
      return true;
    }
    if (aliasesDemo) {
      const qs = params.toString();
      redirect(res, 301, '/c/' + DEMO_SLUG + (qs ? '?' + qs : ''));
      return true;
    }

    if (bare === '/robots.txt') {
      sendFile(req, res, path.join(PAGES_DIR, 'robots.txt'), 'text/plain; charset=utf-8');
      return true;
    }
    if (bare === '/sitemap.xml') {
      sendFile(req, res, path.join(PAGES_DIR, 'sitemap.xml'), 'application/xml; charset=utf-8');
      return true;
    }
    if (pathOnly.startsWith('/seo-assets/')) {
      const file = safeAsset(pathOnly);
      if (!file) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return true;
      }
      sendFile(req, res, file, contentType(file));
      return true;
    }
    const rel = manifest.pages[bare];
    if (rel) {
      const file = path.join(PAGES_DIR, rel);
      if (fs.existsSync(file)) {
        sendFile(req, res, file, 'text/html; charset=utf-8');
        return true;
      }
    }
  }

  if (req.method === 'POST' && bare === '/api/onboarding') {
    watchOnboarding(req, res);
  }

  if (isPrivate(bare)) {
    try { res.setHeader('X-Robots-Tag', 'noindex'); } catch (err) { /* la app igual responde */ }
  }
  return false;
}

if (!http.Server.prototype.__wowSeoLayer) {
  const original = http.Server.prototype.emit;
  http.Server.prototype.emit = function (event, req, res) {
    if (event === 'request' && req && res && !req.__seoSeen) {
      req.__seoSeen = true;
      try {
        if (handle(req, res)) return true;
      } catch (err) {
        // Cualquier fallo de la capa deja pasar la petición al server.cjs.
      }
    }
    return original.apply(this, arguments);
  };
  http.Server.prototype.__wowSeoLayer = true;
}
