import fs from 'fs';
import path from 'path';
import { renderPublic } from '../src/prerender/render';
import { applySeo } from '../src/seo/html';
import { buildJsonLd } from '../src/seo/jsonld';
import { NOT_FOUND_SEO, SEO_PAGES, canonicalUrl, type SeoPage } from '../src/seo/pages';
import { getDoc } from '../src/content/docs';
import { HOME_FAQS } from '../src/content/homeFaqs';

const dist = path.resolve('dist');
const templatePath = path.join(dist, 'index.html');
const template = fs.readFileSync(templatePath, 'utf8');
const outDir = path.join(dist, 'prerender');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const manifest: Record<string, string> = {};

function faqsFor(page: SeoPage) {
  if (page.path === '/') return HOME_FAQS;
  return getDoc(page.path)?.faqs;
}

function writePage(page: SeoPage, body: string) {
  const faqs = faqsFor(page);
  const html = applySeo(
    template.replace(/<div id="root">\s*<\/div>/, () => `<div id="root">${body}</div>`),
    {
      title: page.title,
      description: page.description,
      canonical: canonicalUrl(page.path === '/404' ? '/404' : page.path),
      robots: page.robots,
      ogType: 'website',
      jsonLd: page.kind === 'legal'
        ? undefined
        : buildJsonLd({ includeSoftware: Boolean(page.software), faqs }),
    },
  );
  const rel = page.path === '/' ? 'index.html' : `${page.path.replace(/^\//, '')}.html`;
  const file = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  manifest[page.path] = rel;
}

for (const page of SEO_PAGES) {
  if (page.kind === 'shell') continue;
  const body = renderPublic(page.path);
  if (!body.includes('<h1')) {
    console.error(`Prerender sin H1: ${page.path}`);
    process.exit(1);
  }
  writePage(page, body);
}

const notFoundBody = renderPublic('/404');
writePage(NOT_FOUND_SEO, notFoundBody);
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Prerender: ${Object.keys(manifest).length} páginas en dist/prerender`);
