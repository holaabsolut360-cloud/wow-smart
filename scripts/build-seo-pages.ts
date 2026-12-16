// Genera el paquete HTML estático que sirve seo-layer.cjs.
// No incluye el bundle de la SPA: solo CSS propio y enlaces normales.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { renderPublic } from '../src/prerender/render';
import { applySeo } from '../src/seo/html';
import { buildJsonLd } from '../src/seo/jsonld';
import { SITEMAP_PAGES, SITE_ORIGIN, canonicalUrl, type SeoPage } from '../src/seo/pages';
import { getDoc } from '../src/content/docs';
import { HOME_FAQS } from '../src/content/homeFaqs';

(globalThis as { __WS_SEO_STATIC?: boolean }).__WS_SEO_STATIC = true;

const root = path.resolve('deploy/package');
const pagesDir = path.join(root, 'seo-pages');
const assetsDir = path.join(pagesDir, 'assets');
fs.rmSync(pagesDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });

const distAssets = path.resolve('dist/assets');
const cssFile = fs.readdirSync(distAssets).find(name => name.startsWith('index-') && name.endsWith('.css'));
if (!cssFile) throw new Error('No está dist/assets/index-*.css. Corre vite build primero.');
const css = fs.readFileSync(path.join(distAssets, cssFile));
const hash = crypto.createHash('sha256').update(css).digest('hex').slice(0, 8);
const cssName = `seo-marketing-${hash}.css`;
fs.writeFileSync(path.join(assetsDir, cssName), css);

const GA = 'G-0PTWGNZ7EH';
const cssHref = `/seo-assets/${cssName}`;

function faqsFor(page: SeoPage) {
  if (page.path === '/') return HOME_FAQS;
  return getDoc(page.path)?.faqs;
}

function shell(body: string, page: SeoPage): string {
  const homeScript = page.path === '/' ? `
<script>
(function () {
  try {
    var raw = localStorage.getItem('sb-bdpdwdcaocvnrtggctuw-auth-token');
    if (!raw) return;
    var data = JSON.parse(raw);
    var session = data && (data.access_token ? data : data.currentSession);
    if (!session || !session.access_token) return;
    if (session.expires_at && Number(session.expires_at) * 1000 < Date.now()) return;
    document.querySelectorAll('[data-ws-auth]').forEach(function (el) {
      el.setAttribute('href', '/dashboard');
      if (el.getAttribute('data-ws-auth') === 'label') el.textContent = 'Mi panel';
    });
  } catch (e) {}
})();
</script>` : '';

  const template = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WowSmart</title>
  <meta name="description" content="WowSmart" />
  <meta name="robots" content="index,follow" />
  <link rel="canonical" href="${SITE_ORIGIN}/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="WowSmart" />
  <meta property="og:title" content="WowSmart" />
  <meta property="og:description" content="WowSmart" />
  <meta property="og:url" content="${SITE_ORIGIN}/" />
  <meta property="og:image" content="${SITE_ORIGIN}/og-image.png" />
  <meta property="og:locale" content="es_PE" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="WowSmart" />
  <meta name="twitter:description" content="WowSmart" />
  <meta name="twitter:image" content="${SITE_ORIGIN}/og-image.png" />
  <link rel="icon" href="/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&amp;family=DM+Sans:wght@400;500;600;700;800&amp;display=swap" />
  <link rel="stylesheet" href="${cssHref}" />
  <!--WS_JSONLD-->
  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${GA}', { send_page_view: false });
    gtag('event', 'page_view', { page_path: location.pathname + location.search, page_location: location.href, page_title: document.title });
    document.addEventListener('click', function (event) {
      var node = event.target && event.target.closest ? event.target.closest('a[href*="wa.me"]') : null;
      if (node) gtag('event', 'whatsapp_click');
    });
  </script>
</head>
<body>
  <div id="root">${body}</div>
  <a href="https://wa.me/51901345791?text=${encodeURIComponent('Hola, quiero información sobre WowSmart')}" target="_blank" rel="noopener noreferrer" aria-label="Escríbenos por WhatsApp" class="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-white font-bold shadow-lg">WhatsApp</a>
  ${homeScript}
</body>
</html>`;

  return applySeo(template, {
    title: page.title,
    description: page.description,
    canonical: canonicalUrl(page.path),
    robots: 'index,follow',
    ogType: 'website',
    jsonLd: buildJsonLd({ includeSoftware: Boolean(page.software), faqs: faqsFor(page) }),
  });
}

const manifest: Record<string, string> = {};
for (const page of SITEMAP_PAGES) {
  const body = renderPublic(page.path);
  if (!body.includes('<h1')) {
    console.error('Sin H1:', page.path);
    process.exit(1);
  }
  if (body.includes('/assets/index-') || body.includes('type="module"')) {
    console.error('La página arrastra el bundle de la SPA:', page.path);
    process.exit(1);
  }
  const html = shell(body, page);
  if (html.includes('/assets/index-') || html.includes('index-nVYvMmVn')) {
    console.error('El HTML final referencia el bundle vivo:', page.path);
    process.exit(1);
  }
  const rel = page.path === '/' ? 'index.html' : `${page.path.replace(/^\//, '')}.html`;
  const file = path.join(pagesDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  manifest[page.path] = rel;
}

fs.writeFileSync(path.join(pagesDir, 'manifest.json'), JSON.stringify({ css: cssHref, pages: manifest }, null, 2));

const urls = SITEMAP_PAGES.map(page => {
  const loc = page.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${page.path}`;
  return `  <url><loc>${loc}</loc><lastmod>${page.lastmod}</lastmod></url>`;
}).join('\n');
fs.writeFileSync(
  path.join(pagesDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
);
fs.writeFileSync(
  path.join(pagesDir, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /superadmin\nDisallow: /checkout\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
);

console.log(`seo-pages: ${Object.keys(manifest).length} HTML, css ${cssName}`);
