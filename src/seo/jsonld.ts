import { IGV_RATE, PLAN_MONTHLY_PRICES, withIgv } from '../config/plans';
import { SITE_ORIGIN } from './pages';

export type FaqItem = { q: string; a: string };

const offer = (name: string, monthly: number, description: string) => ({
  '@type': 'Offer',
  name,
  price: monthly.toFixed(2),
  priceCurrency: 'PEN',
  description: `${description} Precio mensual sin IGV. Con IGV (${IGV_RATE * 100}%): S/ ${withIgv(monthly).toFixed(2)}.`,
  url: `${SITE_ORIGIN}/precios`,
});

export function organizationNode() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_ORIGIN}/#organization`,
    name: 'WowSmart',
    legalName: 'ABSOLUT360 WOW SACS',
    url: SITE_ORIGIN,
    logo: `${SITE_ORIGIN}/logo-trim.png`,
    email: 'ventas@wow-smart.com',
    telephone: '+51901345791',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Lima',
      addressCountry: 'PE',
    },
    taxID: '20613616978',
  };
}

export function softwareNode() {
  return {
    '@type': 'SoftwareApplication',
    '@id': `${SITE_ORIGIN}/#software`,
    name: 'WowSmart',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: SITE_ORIGIN,
    description: 'Sistema de ventas, punto de venta, catálogo digital, tienda online e inventario para negocios en Perú. Cobros con Yape y Plin. Prueba de 15 días sin tarjeta.',
    offers: [
      offer('Emprendedor', PLAN_MONTHLY_PRICES.Emprendedor, 'Catálogo digital, pedidos por WhatsApp y código QR. Hasta 50 productos y 1 usuario.'),
      offer('Negocio Pequeño', PLAN_MONTHLY_PRICES['Negocio Pequeño'], 'Punto de venta, inventario, caja, CRM, reportes, Yape y Plin, fidelización y Google Wallet. Hasta 300 productos y 3 usuarios.'),
      offer('Empresa', PLAN_MONTHLY_PRICES.Empresa, 'Todo lo de Negocio Pequeño, más cupones, alertas por cercanía, varias sucursales, reportes avanzados y soporte prioritario. Hasta 700 productos.'),
    ],
    provider: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}

export function faqNode(faqs: FaqItem[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map(faq => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
}

export function buildJsonLd(opts: { includeSoftware: boolean; faqs?: FaqItem[] }) {
  const graph: object[] = [organizationNode()];
  if (opts.includeSoftware) graph.push(softwareNode());
  if (opts.faqs && opts.faqs.length) graph.push(faqNode(opts.faqs));
  return { '@context': 'https://schema.org', '@graph': graph };
}
