// Metadatos por ruta. lastmod es la fecha real del contenido, no la de cada
// petición. El sitemap solo incluye páginas que queremos indexar.

export const SITE_ORIGIN = 'https://wow-smart.com';
export const CONTENT_UPDATED = '2026-12-16';

export type Robots = 'index,follow' | 'noindex,nofollow';
export type PageKind = 'home' | 'marketing' | 'blog' | 'legal' | 'shell';

export type SeoPage = {
  path: string;
  title: string;
  description: string;
  robots: Robots;
  sitemap: boolean;
  lastmod?: string;
  kind: PageKind;
  /** Incluye SoftwareApplication con las ofertas de los planes. */
  software?: boolean;
};

/** URLs finales de Google Ads. No cambiar estos slugs. */
export const ADS_LANDING_PATHS = [
  '/punto-de-venta',
  '/catalogo-digital',
  '/tienda-online',
  '/inventario',
  '/cobros-yape-plin',
  '/fidelizacion',
  '/bodegas',
  '/minimarkets',
  '/restaurantes',
  '/ferreterias',
  '/tiendas-de-ropa',
  '/precios',
  '/blog',
] as const;

export const BLOG_POST_PATHS = [
  '/blog/control-de-ventas-bodega',
  '/blog/catalogo-digital-whatsapp',
  '/blog/como-cobrar-con-yape-y-plin',
] as const;

const indexable = (path: string, title: string, description: string, kind: PageKind, software = false): SeoPage => ({
  path,
  title,
  description,
  robots: 'index,follow',
  sitemap: true,
  lastmod: CONTENT_UPDATED,
  kind,
  software,
});

export const SEO_PAGES: SeoPage[] = [
  indexable(
    '/',
    'WowSmart | Sistema de ventas, punto de venta y catálogo digital en Perú',
    'Sistema de ventas para bodegas, tiendas y restaurantes en Perú. Punto de venta, inventario, tienda online y cobros con Yape o Plin. Prueba 15 días gratis, sin tarjeta.',
    'home',
    true,
  ),
  indexable(
    '/punto-de-venta',
    'Sistema punto de venta en Perú | WowSmart',
    'Punto de venta para celular o computadora: registra ventas, calcula el vuelto y anota Yape, Plin o efectivo. Prueba WowSmart 15 días gratis, sin tarjeta.',
    'marketing',
  ),
  indexable(
    '/catalogo-digital',
    'Catálogo digital para negocios en Perú | WowSmart',
    'Arma tu catálogo con fotos y precios, compártelo con un QR y recibe pedidos por WhatsApp. Prueba 15 días gratis, sin tarjeta y sin comisión por venta.',
    'marketing',
  ),
  indexable(
    '/tienda-online',
    'Tienda online para tu negocio en Perú | WowSmart',
    'Crea una tienda online con carrito y pedidos por WhatsApp, sin comisión por venta. Prueba WowSmart 15 días gratis, sin tarjeta.',
    'marketing',
  ),
  indexable(
    '/inventario',
    'Sistema de inventario y control de stock | WowSmart',
    'Controla entradas, salidas y productos por agotarse. El inventario de WowSmart está en los planes Negocio Pequeño y Empresa. Prueba 15 días gratis.',
    'marketing',
  ),
  indexable(
    '/cobros-yape-plin',
    'Cobra con Yape y Plin en tu tienda | WowSmart',
    'Muestra tu QR de Yape o Plin en el catálogo y registra el cobro en el punto de venta. WowSmart no es un procesador de tarjetas. Prueba 15 días gratis.',
    'marketing',
  ),
  indexable(
    '/fidelizacion',
    'Programa de fidelización y tarjeta en Google Wallet | WowSmart',
    'Puntos, niveles y premios para que tus clientes vuelvan. Tarjeta de puntos y Google Wallet en los planes Negocio Pequeño y Empresa. Prueba 15 días.',
    'marketing',
  ),
  indexable(
    '/bodegas',
    'Sistema para bodegas en Perú | WowSmart',
    'Ventas, stock, fiados y catálogo por WhatsApp para tu bodega. Punto de venta e inventario en el plan Negocio Pequeño. Prueba 15 días gratis, sin tarjeta.',
    'marketing',
  ),
  indexable(
    '/minimarkets',
    'Programa para minimarket en Perú | WowSmart',
    'Punto de venta, inventario y caja para minimarkets. También catálogo digital y cobro con Yape o Plin. Prueba WowSmart 15 días gratis, sin tarjeta.',
    'marketing',
  ),
  indexable(
    '/restaurantes',
    'Punto de venta para restaurantes y carta digital | WowSmart',
    'Carta con fotos y QR, pedidos por WhatsApp y punto de venta para tu restaurante o cafetería. Prueba 15 días gratis, sin tarjeta. No emite boleta SUNAT.',
    'marketing',
  ),
  indexable(
    '/ferreterias',
    'Sistema para ferreterías en Perú | WowSmart',
    'Ordena productos, stock y ventas de tu ferretería. Hasta 300 o 700 productos según el plan. Prueba WowSmart 15 días gratis, sin tarjeta.',
    'marketing',
  ),
  indexable(
    '/tiendas-de-ropa',
    'Sistema para tienda de ropa y boutique | WowSmart',
    'Catálogo, tallas, punto de venta e inventario para tiendas de ropa. Prueba WowSmart 15 días gratis, sin tarjeta. Sin comisión por venta.',
    'marketing',
  ),
  indexable(
    '/precios',
    'Precios WowSmart | Planes desde S/ 15 al mes',
    'Emprendedor S/ 15, Negocio Pequeño S/ 39 y Empresa S/ 79 al mes, sin IGV. Prueba 15 días gratis, sin tarjeta. Plan anual con 20% de descuento.',
    'marketing',
    true,
  ),
  indexable(
    '/blog',
    'Guías para vender y ordenar tu negocio | WowSmart',
    'Guías en español peruano sobre ventas, catálogo digital, inventario y cobros con Yape y Plin. Sin trucos: lo que sí puedes hacer con WowSmart.',
    'blog',
  ),
  indexable(
    '/blog/control-de-ventas-bodega',
    'Cómo llevar el control de ventas de tu bodega | WowSmart',
    'Deja el cuaderno: qué anotar en cada venta, cómo ver lo que se agota y cómo cuadrar el día en una bodega. Guía práctica y prueba de 15 días.',
    'blog',
  ),
  indexable(
    '/blog/catalogo-digital-whatsapp',
    'Cómo hacer un catálogo digital para WhatsApp | WowSmart',
    'Paso a paso para publicar productos, compartir el enlace o el QR y recibir el pedido en tu WhatsApp. Prueba 15 días gratis, sin tarjeta.',
    'blog',
  ),
  indexable(
    '/blog/como-cobrar-con-yape-y-plin',
    'Cómo cobrar con Yape y Plin en tu catálogo | WowSmart',
    'Qué configurar para mostrar tu QR, cómo llega el pedido y qué anotar en caja. WowSmart no procesa la tarjeta ni emite boleta SUNAT.',
    'blog',
  ),
  {
    path: '/terminos',
    title: 'Términos y Condiciones | WowSmart',
    description: 'Términos y condiciones de uso de WowSmart, operado por ABSOLUT360 WOW SACS en Lima, Perú.',
    robots: 'index,follow',
    sitemap: false,
    kind: 'legal',
  },
  {
    path: '/privacidad',
    title: 'Política de Privacidad | WowSmart',
    description: 'Cómo WowSmart trata los datos de las cuentas y de los negocios que usan la plataforma.',
    robots: 'index,follow',
    sitemap: false,
    kind: 'legal',
  },
  {
    path: '/legal',
    title: 'Aviso Legal | WowSmart',
    description: 'Datos de ABSOLUT360 WOW SACS, titular de WowSmart, RUC 20613616978, Lima, Perú.',
    robots: 'index,follow',
    sitemap: false,
    kind: 'legal',
  },
  {
    path: '/cookies',
    title: 'Política de Cookies | WowSmart',
    description: 'Cookies y medición que usa el sitio de WowSmart.',
    robots: 'index,follow',
    sitemap: false,
    kind: 'legal',
  },
  {
    path: '/reclamaciones',
    title: 'Libro de Reclamaciones | WowSmart',
    description: 'Libro de reclamaciones de WowSmart, ABSOLUT360 WOW SACS, Lima, Perú.',
    robots: 'index,follow',
    sitemap: false,
    kind: 'legal',
  },
  {
    path: '/auth',
    title: 'Ingresar o crear cuenta | WowSmart',
    description: 'Crea tu cuenta de WowSmart. La prueba dura 15 días y no pide tarjeta. El negocio se activa al terminar el registro.',
    robots: 'noindex,nofollow',
    sitemap: false,
    kind: 'shell',
  },
  {
    path: '/dashboard',
    title: 'Panel de tu negocio | WowSmart',
    description: 'Panel privado de WowSmart.',
    robots: 'noindex,nofollow',
    sitemap: false,
    kind: 'shell',
  },
  {
    path: '/superadmin',
    title: 'Administración | WowSmart',
    description: 'Acceso restringido de WowSmart.',
    robots: 'noindex,nofollow',
    sitemap: false,
    kind: 'shell',
  },
  {
    path: '/checkout',
    title: 'Pago de suscripción | WowSmart',
    description: 'Pago de un plan de WowSmart.',
    robots: 'noindex,nofollow',
    sitemap: false,
    kind: 'shell',
  },
];

export const NOT_FOUND_SEO: SeoPage = {
  path: '/404',
  title: 'Página no encontrada | WowSmart',
  description: 'Esta página no existe en WowSmart.',
  robots: 'noindex,nofollow',
  sitemap: false,
  kind: 'shell',
};

export const SITEMAP_PAGES = SEO_PAGES.filter(page => page.sitemap);

export function normalizePath(pathname: string): string {
  const bare = String(pathname || '/').split('?')[0].split('#')[0] || '/';
  if (bare.length > 1 && bare.endsWith('/')) return bare.replace(/\/+$/, '');
  return bare || '/';
}

export function findSeoPage(pathname: string): SeoPage | undefined {
  const path = normalizePath(pathname);
  return SEO_PAGES.find(page => page.path === path);
}

export function isIndexablePath(pathname: string): boolean {
  return Boolean(findSeoPage(pathname)?.sitemap);
}

/** Rutas de la aplicación que responden 200 (el resto es 404). */
export function isKnownAppPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (findSeoPage(path)) return true;
  if (/^\/checkout\/[^/]+$/.test(path)) return true;
  if (/^\/c\/[^/]+$/.test(path)) return true;
  if (/^\/c\/[^/]+\/mis-puntos$/.test(path)) return true;
  return false;
}

export function canonicalUrl(pathname: string): string {
  const path = normalizePath(pathname);
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

export function shellSeo(pathname: string): { status: number; seo: SeoPage } {
  const path = normalizePath(pathname);
  const exact = findSeoPage(path);
  if (exact) return { status: 200, seo: exact };
  if (/^\/checkout\/[^/]+$/.test(path)) {
    return { status: 200, seo: { ...SEO_PAGES.find(page => page.path === '/checkout')!, path } };
  }
  if (/^\/c\/[^/]+\/mis-puntos$/.test(path)) {
    return {
      status: 200,
      seo: {
        path,
        title: 'Mi tarjeta de puntos | WowSmart',
        description: 'Tarjeta de puntos de un negocio en WowSmart.',
        robots: 'noindex,nofollow',
        sitemap: false,
        kind: 'shell',
      },
    };
  }
  return { status: 404, seo: { ...NOT_FOUND_SEO, path } };
}
