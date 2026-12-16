export type FaqItem = { q: string; a: string };

// Preguntas visibles en la portada y en el FAQPage de la home.
// No sustituyen las preguntas de pago que ya estaban: se suman.
export const HOME_FAQS: FaqItem[] = [
  {
    q: '¿Qué es WowSmart?',
    a: 'WowSmart es un sistema en la nube para negocios en Perú. Sirve para armar un catálogo digital o una tienda online con pedidos por WhatsApp, y en los planes Negocio Pequeño y Empresa también para el punto de venta, el inventario, la caja y la fidelización de clientes.',
  },
  {
    q: '¿Sirve para una bodega, un minimarket o un restaurante?',
    a: 'Sí. El mismo panel se usa en bodegas, minimarkets, restaurantes, ferreterías y tiendas de ropa. Tú cargas tus productos, tus precios y tu WhatsApp. Hay páginas por rubro si quieres ver ejemplos de uso.',
  },
  {
    q: '¿Necesito instalar un programa?',
    a: 'No. WowSmart se abre en el navegador del celular o de la computadora. No hay que instalar una caja registradora ni una aplicación de escritorio. Conviene tener internet para vender y para recibir el pedido por WhatsApp.',
  },
  {
    q: '¿La prueba de 15 días pide tarjeta?',
    a: 'No. Creas tu cuenta, confirmas el correo si te lo pedimos y registras tu negocio. Los 15 días empiezan cuando el negocio queda creado. No es un plan gratis para siempre: al terminar eliges Emprendedor, Negocio Pequeño o Empresa.',
  },
  {
    q: '¿Cobran comisión por cada venta?',
    a: 'No cobramos un porcentaje de lo que vendes. Pagas la suscripción del plan, si decides continuar. El pedido de tu catálogo llega a tu WhatsApp y el dinero del cliente te lo paga a ti, por ejemplo con Yape o Plin.',
  },
  {
    q: '¿WowSmart emite boleta o factura electrónica de SUNAT?',
    a: 'No. WowSmart no emite comprobantes electrónicos de SUNAT ni se conecta a la SUNAT. Te ayuda a registrar la venta, el stock y el cobro. La boleta o factura la sigues emitiendo como lo haces hoy, con el medio que ya uses.',
  },
];
