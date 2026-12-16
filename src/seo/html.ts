// Reemplaza título, descripción, canónica, Open Graph y robots en el HTML
// ya construido. No usa React: lo llama el prerender y el servidor.

export type SeoHead = {
  title: string;
  description: string;
  canonical: string;
  robots: 'index,follow' | 'noindex,nofollow';
  jsonLd?: unknown;
  ogType?: string;
};

const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function replaceAttr(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) return html;
  return html.replace(pattern, (_m, start: string, end: string) => `${start}${esc(value)}${end}`);
}

export function applySeo(html: string, seo: SeoHead): string {
  let out = html.replace(/<html lang="[^"]*">/, '<html lang="es-PE">');
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(seo.title)}</title>`);
  out = replaceAttr(out, /(<meta name="description" content=")[^"]*(")/, seo.description);
  out = replaceAttr(out, /(<link rel="canonical" href=")[^"]*(")/, seo.canonical);
  out = replaceAttr(out, /(<meta property="og:title" content=")[^"]*(")/, seo.title);
  out = replaceAttr(out, /(<meta property="og:description" content=")[^"]*(")/, seo.description);
  out = replaceAttr(out, /(<meta property="og:url" content=")[^"]*(")/, seo.canonical);
  out = replaceAttr(out, /(<meta name="twitter:title" content=")[^"]*(")/, seo.title);
  out = replaceAttr(out, /(<meta name="twitter:description" content=")[^"]*(")/, seo.description);
  if (seo.ogType) out = replaceAttr(out, /(<meta property="og:type" content=")[^"]*(")/, seo.ogType);

  if (/<meta name="robots" content="/.test(out)) {
    out = replaceAttr(out, /(<meta name="robots" content=")[^"]*(")/, seo.robots);
  } else {
    out = out.replace('</title>', `</title>\n    <meta name="robots" content="${esc(seo.robots)}" />`);
  }

  const json = seo.jsonLd == null
    ? ''
    : `<script type="application/ld+json">${JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c')}</script>`;
  if (out.includes('<!--WS_JSONLD-->')) out = out.replace('<!--WS_JSONLD-->', json);
  else if (json) out = out.replace('</head>', `    ${json}\n</head>`);
  return out;
}
