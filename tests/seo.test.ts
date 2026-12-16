import { describe, expect, it } from 'vitest';
import { ADS_LANDING_PATHS, BLOG_POST_PATHS, SITEMAP_PAGES } from '../src/seo/pages';
import { apexRedirectUrl, demoLocation, loginLocation, registroLocation } from '../src/seo/redirects';
import { applySeo } from '../src/seo/html';
import { softwareNode } from '../src/seo/jsonld';
import { PLAN_MONTHLY_PRICES, withIgv } from '../src/config/plans';
import { DOCS, getDoc } from '../src/content/docs';
import { trackTrialActivated } from '../src/lib/analytics';

describe('SEO público', () => {
  it('el sitemap incluye las URLs de anuncios y las guías, y no /auth', () => {
    const paths = SITEMAP_PAGES.map(page => page.path);
    for (const path of ADS_LANDING_PATHS) expect(paths).toContain(path);
    for (const path of BLOG_POST_PATHS) expect(paths).toContain(path);
    expect(paths).toContain('/');
    expect(paths).not.toContain('/auth');
    expect(paths).not.toContain('/terminos');
    expect(SITEMAP_PAGES.every(page => page.lastmod === '2026-12-16')).toBe(true);
  });

  it('cada landing de anuncios tiene contenido propio', () => {
    for (const path of [...ADS_LANDING_PATHS, ...BLOG_POST_PATHS]) {
      if (path === '/blog') continue;
      const doc = getDoc(path);
      expect(doc?.h1).toBeTruthy();
      const words = JSON.stringify(doc).split(/\s+/).length;
      expect(words).toBeGreaterThan(400);
    }
    expect(DOCS.map(doc => doc.path)).not.toContain('/fidelizacion-clientes');
    expect(DOCS.map(doc => doc.path)).not.toContain('/sistema-para-bodegas');
  });

  it('conserva UTM en los atajos y pone trial=true en /registro', () => {
    const utm = new URLSearchParams('utm_source=google&utm_campaign=pos');
    expect(registroLocation(utm)).toBe('/auth?utm_source=google&utm_campaign=pos&mode=register&trial=true');
    expect(loginLocation(utm)).toBe('/auth?utm_source=google&utm_campaign=pos');
    expect(demoLocation(utm, 'lux-1784674673216')).toBe('/c/lux-1784674673216?utm_source=google&utm_campaign=pos');
    expect(registroLocation(new URLSearchParams('trial=false'))).toContain('trial=true');
    expect(apexRedirectUrl('www.wow-smart.com', '/bodegas?utm_source=ads')).toBe('https://wow-smart.com/bodegas?utm_source=ads');
    expect(apexRedirectUrl('localhost', '/bodegas')).toBeNull();
  });

  it('applySeo pone noindex y canónica propia', () => {
    const html = `<html lang="es"><head><title>Viejo</title><meta name="description" content="x" /><link rel="canonical" href="https://wow-smart.com/" /><meta property="og:title" content="a" /><meta property="og:description" content="b" /><meta property="og:url" content="https://wow-smart.com/" /><meta name="twitter:title" content="a" /><meta name="twitter:description" content="b" /></head><body><div id="root"></div></body></html>`;
    const out = applySeo(html, {
      title: 'Ingresar | WowSmart',
      description: 'Cuenta',
      canonical: 'https://wow-smart.com/auth',
      robots: 'noindex,nofollow',
    });
    expect(out).toContain('lang="es-PE"');
    expect(out).toContain('<title>Ingresar | WowSmart</title>');
    expect(out).toContain('noindex,nofollow');
    expect(out).toContain('href="https://wow-smart.com/auth"');
    expect(out).not.toContain('href="https://wow-smart.com/"');
  });

  it('las ofertas del JSON-LD usan los precios reales, sin IGV', () => {
    const node = softwareNode() as { offers: { name: string; price: string }[] };
    expect(node.offers.map(offer => offer.price)).toEqual(['15.00', '39.00', '79.00']);
    expect(withIgv(PLAN_MONTHLY_PRICES.Emprendedor)).toBe(17.7);
    expect(withIgv(PLAN_MONTHLY_PRICES['Negocio Pequeño'])).toBe(46.02);
    expect(withIgv(PLAN_MONTHLY_PRICES.Empresa)).toBe(93.22);
    expect(JSON.stringify(node)).not.toContain('aggregateRating');
  });
});

describe('trial_activated', () => {
  it('se envía una vez por negocio y no se repite si ya se guardó', () => {
    localStorage.clear();
    window.dataLayer = [];
    trackTrialActivated('negocio-1', { rubro: 'tienda' });
    trackTrialActivated('negocio-1', { rubro: 'tienda' });
    trackTrialActivated('negocio-2', { rubro: 'bodega' });
    localStorage.setItem('ws_trial_activated_negocio-3', '1');
    trackTrialActivated('negocio-3', { rubro: 'otro' });
    const fired = window.dataLayer.filter((entry: { event?: string }) => entry.event === 'trial_activated');
    expect(fired.map((entry: { business_id?: string }) => entry.business_id)).toEqual(['negocio-1', 'negocio-2']);
  });
});
