import type { FaqItem } from './homeFaqs';

export type DocSection = { h2: string; paragraphs: string[]; bullets?: string[] };

export type Doc = {
  path: string;
  h1: string;
  kicker: string;
  lede: string;
  sections: DocSection[];
  faqs: FaqItem[];
  related: { href: string; label: string }[];
};

const trial = 'La prueba dura 15 días, empieza cuando creas el negocio y no pide tarjeta. No es un plan gratis para siempre.';

export const DOCS: Doc[] = [
  {
    path: '/punto-de-venta',
    h1: 'Sistema punto de venta para tu negocio en Perú',
    kicker: 'Punto de venta',
    lede: 'WowSmart es un punto de venta en el navegador para anotar la venta en el momento: buscas el producto, armas el ticket, eliges cómo te pagaron y guardas la venta. Sirve en el celular del mostrador o en una computadora. No reemplaza tu emisión de boletas SUNAT.',
    sections: [
      {
        h2: 'Qué hace el punto de venta de WowSmart',
        paragraphs: [
          'En el punto de venta buscas por nombre, filtras por categoría y agregas productos al ticket. Si el producto tiene stock, el sistema no te deja vender más de lo que hay. Puedes poner un descuento y elegir si esa venta lleva IGV (por ejemplo 18%) o si el impuesto va en cero.',
          'Al cobrar eliges el medio: efectivo, Yape, Plin, transferencia, tarjeta, mixto, crédito o vale. Si te pagan en efectivo, escribes cuánto te entregaron y WowSmart calcula el vuelto. La venta queda como pagada, salvo que la marques como crédito.',
          'También puedes asociar la venta a un cliente que ya esté en tu directorio, o crear uno en el momento, y anotar el nombre de quien atendió. Hay un selector de caja (por ejemplo Caja Principal) para saber en qué caja se registró.',
        ],
      },
      {
        h2: 'Para quién es, y en qué plan está',
        paragraphs: [
          'Está pensado para bodegas, minimarkets, ferreterías, tiendas de ropa y restaurantes que hoy anotan en un cuaderno o en el chat. No necesitas un programa instalado: abres el panel desde el celular o la PC.',
          'En la tabla de precios, el punto de venta, el inventario y la caja diaria están en Negocio Pequeño (S/ 39 al mes + IGV) y en Empresa (S/ 79 al mes + IGV). El plan Emprendedor (S/ 15 al mes + IGV) incluye el catálogo digital, los pedidos por WhatsApp y el código QR, hasta 50 productos y 1 usuario. Negocio Pequeño llega a 300 productos y 3 usuarios. Empresa llega a 700 productos.',
          trial,
        ],
      },
      {
        h2: 'Lo que no hace',
        paragraphs: [
          'WowSmart no emite boleta ni factura electrónica de SUNAT y no se conecta a la SUNAT. Si hoy das boleta con otro medio, sigues haciéndolo igual. El punto de venta te deja el registro comercial de la venta, el medio de pago y el stock.',
          'El botón de tarjeta del punto de venta anota que te pagaron con tarjeta. No cobra la tarjeta del cliente ni pasa por una pasarela. El pago con tarjeta de la suscripción de WowSmart, vía Izipay, figura como próximamente y todavía no está activo. La suscripción se puede coordinar con Yape o Plin.',
        ],
      },
      {
        h2: 'Cómo se ve el día a día',
        paragraphs: [
          'Por la mañana abres el panel y atiendes en el mostrador. Cada venta descuenta stock. En el resumen del negocio ves las ventas del día, los gastos del día y la utilidad del día. Eso no es un arqueo de billetes contados uno por uno: es el total de lo que registraste.',
          'Si alguien se lleva fiado, puedes dejar la venta en crédito y seguir el saldo en Cuentas por cobrar, donde ves lo pendiente y lo vencido. El detalle de inventario está en la página de inventario.',
        ],
      },
    ],
    faqs: [
      { q: '¿El punto de venta es gratis?', a: 'Puedes probar WowSmart 15 días sin tarjeta. El punto de venta forma parte de los planes Negocio Pequeño (S/ 39 + IGV) y Empresa (S/ 79 + IGV), no del plan Emprendedor.' },
      { q: '¿Funciona solo con internet?', a: 'Sí. Es una página web. Si se corta la luz o la señal, no puedes registrar en el sistema hasta que vuelva. Conviene tener un plan B (anotar y pasar luego) si tu zona se queda sin señal.' },
      { q: '¿Puedo usarlo en el celular?', a: 'Sí. El punto de venta se abre en el navegador del celular o de la computadora. No hay una aplicación aparte que descargar para la caja.' },
      { q: '¿Emite boleta SUNAT?', a: 'No. WowSmart no emite comprobantes electrónicos. Registras la venta y el cobro; el comprobante lo emites como ya lo haces.' },
    ],
    related: [
      { href: '/inventario', label: 'Inventario' },
      { href: '/cobros-yape-plin', label: 'Cobros con Yape y Plin' },
      { href: '/bodegas', label: 'Sistema para bodegas' },
      { href: '/precios', label: 'Ver precios' },
    ],
  },
  {
    path: '/catalogo-digital',
    h1: 'Catálogo digital para tu negocio, con pedidos por WhatsApp',
    kicker: 'Catálogo digital',
    lede: 'Un catálogo digital de WowSmart es una página con tus productos, fotos, precios y un botón para pedir. La compartes con un enlace o un código QR. El pedido le llega a tu WhatsApp, no a un marketplace que te cobre comisión por venta.',
    sections: [
      {
        h2: 'Qué ve tu cliente',
        paragraphs: [
          'Ve el nombre de tu negocio, tu logo si lo cargas, las categorías y los productos con foto y precio. Si un producto tiene precio de oferta, se muestra el descuento. Si no hay stock, el botón queda como agotado. Puede armar un carrito, ver el subtotal, el IGV (18%) y el total, y enviar el pedido.',
          'El mensaje sale por WhatsApp al número que tú configuraste, con el detalle de cantidades y precios. No es un pago automático: tú confirmas y coordinas la entrega o el recojo. Si cargaste tu número y tu QR de Yape o Plin, el cliente también los ve para pagarte.',
        ],
      },
      {
        h2: 'Cómo lo armas',
        paragraphs: [
          'Creas la cuenta, confirmas el correo si hace falta y registras el negocio con su WhatsApp. Ese número es obligatorio porque por ahí llegan los pedidos. Puedes partir con tres productos de ejemplo (restaurante, tienda o accesorios) y editarlos, o cargarlos tú desde cero.',
          'Después agregas nombre, descripción, precio, categoría, foto y stock. Si vendes ropa u opciones, el producto acepta variantes (por ejemplo talla o color) y un SKU. Compartes el enlace /c/tu-negocio o el QR que está en el plan.',
          'El catálogo digital, los pedidos por WhatsApp y el QR están en todos los planes, incluido Emprendedor (S/ 15 al mes + IGV, hasta 50 productos y 1 usuario). Negocio Pequeño sube a 300 productos. Empresa, a 700.',
        ],
      },
      {
        h2: 'Para quién tiene sentido',
        paragraphs: [
          'Para quien vende por WhatsApp y hoy manda fotos sueltas, un PDF o un estado que se pierde. También para el local que quiere un QR en el mostrador, en la mesa o en la bolsa: el cliente mira precios sin preguntar uno por uno.',
          'No es una tienda dentro de Instagram ni un marketplace. Es tu página. WowSmart no se queda con un porcentaje de la venta. La suscripción es el pago del plan, si después de la prueba decides seguir.',
        ],
        bullets: [
          'Un solo enlace para todo el catálogo, en vez de reenviar fotos.',
          'Precios visibles, con oferta si la cargas.',
          'Pedido armado, con cantidades, para que no te dicten el pedido a medias.',
          'QR para imprimir y pegar en el local.',
        ],
      },
      {
        h2: 'Lo que conviene dejar claro en el catálogo',
        paragraphs: [
          'Escribe horarios, dirección y el tiempo de entrega en la descripción del negocio. El catálogo no reparte solo: tú coordinas por WhatsApp. Si un producto se acabó, actualiza el stock para que no te lo pidan.',
          trial + ' En esos días puedes publicar el catálogo y compartirlo. El punto de venta y el inventario avanzado están en los planes Negocio Pequeño y Empresa.',
        ],
      },
    ],
    faqs: [
      { q: '¿El catálogo tiene comisión por pedido?', a: 'No. WowSmart no cobra un porcentaje de la venta. El cliente te escribe a tu WhatsApp y te paga a ti.' },
      { q: '¿Mis clientes tienen que crear una cuenta?', a: 'No. Abren el enlace o el QR, eligen productos y envían el pedido por WhatsApp.' },
      { q: '¿Puedo tener catálogo y punto de venta a la vez?', a: 'Sí, si estás en Negocio Pequeño o Empresa. Emprendedor incluye el catálogo y los pedidos por WhatsApp.' },
      { q: '¿Sale en Google con el nombre de mi negocio?', a: 'Tu catálogo tiene su propia dirección y, cuando existe, su título. Que Google lo muestre depende de Google, no de una promesa nuestra.' },
    ],
    related: [
      { href: '/tienda-online', label: 'Tienda online' },
      { href: '/blog/catalogo-digital-whatsapp', label: 'Guía: catálogo para WhatsApp' },
      { href: '/cobros-yape-plin', label: 'Cobrar con Yape y Plin' },
      { href: '/precios', label: 'Ver precios' },
    ],
  },
  {
    path: '/tienda-online',
    h1: 'Tienda online para tu negocio, sin comisión por venta',
    kicker: 'Tienda online',
    lede: 'La tienda online de WowSmart es tu catálogo con carrito: el cliente elige, ve el total con IGV y te manda el pedido por WhatsApp. Tú sigues siendo quien cobra, entrega y atiende. No es un marketplace y no te descontamos un porcentaje de cada venta.',
    sections: [
      {
        h2: 'En qué se diferencia de solo publicar fotos',
        paragraphs: [
          'En el estado de WhatsApp el precio se pierde, la foto se mezcla con otra y no queda un total. En la tienda el producto tiene nombre, precio y, si quieres, precio de oferta. El carrito suma cantidades, muestra el IGV del 18% y arma el mensaje.',
          'Eso sirve para una bodega que reparte en el barrio, una tienda de ropa que vende por inbox, un restaurante que manda la carta, o una ferretería que no quiere repetir el precio del mismo tornillo veinte veces.',
        ],
      },
      {
        h2: 'Qué incluye y qué no',
        paragraphs: [
          'Incluye página pública, categorías, fotos, precios, stock visible, carrito, QR y el pedido al WhatsApp del negocio. Puedes mostrar Yape y Plin si cargaste el número y el QR. El plan Emprendedor ya trae la tienda online (en la tabla de precios figura como “Tienda online lista en 5 minutos”), hasta 50 productos, sin comisión por venta.',
          'No incluye pasarela que cobre la tarjeta del cliente, ni envíos integrados con un courier, ni boleta electrónica SUNAT. El envío lo coordinas tú. El comprobante lo emites tú, como hoy. WowSmart no promete ventas: te deja la página lista para compartir.',
        ],
      },
      {
        h2: 'Cómo empezar sin enredarte',
        paragraphs: [
          'Registra el negocio con el WhatsApp donde sí vas a contestar. Carga primero los productos que más te piden, no todo el almacén el primer día. Revisa que el precio sea el de venta, no el costo. Comparte el enlace en tu estado, en la biografía y en un QR impreso.',
          'Cuando el pedido llega, confirmas stock y forma de pago. Si además quieres registrar esa venta en caja y descontar inventario desde el punto de venta, ese módulo está en Negocio Pequeño (S/ 39 + IGV) y Empresa (S/ 79 + IGV).',
          trial,
        ],
      },
      {
        h2: 'Precios de la suscripción, no de tus productos',
        paragraphs: [
          'Tus precios los pones tú. La suscripción de WowSmart es aparte: S/ 15, S/ 39 o S/ 79 al mes, sin IGV. Con IGV (18%) quedan en S/ 17.70, S/ 46.02 y S/ 93.22. El plan anual tiene 20% de descuento sobre el precio mensual sin IGV y se paga una sola vez por los 12 meses.',
        ],
      },
    ],
    faqs: [
      { q: '¿Es una tienda gratis para siempre?', a: 'No. Hay 15 días de prueba sin tarjeta. Después eliges un plan. El más pequeño, con tienda y catálogo, es Emprendedor a S/ 15 al mes más IGV.' },
      { q: '¿Puedo vender en todo el Perú?', a: 'Puedes compartir el enlace con quien quieras. El reparto, el pago y la cobertura los defines tú con el cliente por WhatsApp.' },
      { q: '¿Mis productos los ve otra tienda?', a: 'Cada negocio tiene su propio catálogo, con su enlace. No estás dentro de un centro comercial virtual de WowSmart.' },
      { q: '¿Hay comisión si vendo mucho?', a: 'No cobramos comisión por venta. Si tus ventas crecen, el límite que cambia es la cantidad de productos del plan (50, 300 o 700), no un porcentaje.' },
    ],
    related: [
      { href: '/catalogo-digital', label: 'Catálogo digital' },
      { href: '/cobros-yape-plin', label: 'Cobrar con Yape y Plin' },
      { href: '/precios', label: 'Precios de los planes' },
      { href: '/blog/catalogo-digital-whatsapp', label: 'Guía paso a paso' },
    ],
  },
  {
    path: '/inventario',
    h1: 'Sistema de inventario para saber qué se acaba',
    kicker: 'Inventario',
    lede: 'El inventario de WowSmart registra cuántas unidades tienes, las entradas y salidas, y te marca lo que está bajo. No es un almacén industrial con códigos de ubicación: es el control que una bodega, un minimarket o una ferretería necesita para dejar de adivinar.',
    sections: [
      {
        h2: 'Qué puedes ver',
        paragraphs: [
          'Cada producto puede llevar stock. Cuando vendes en el punto de venta, la cantidad baja. En inventario ves el total de ítems, cuántos están bajos y el valor del stock. Puedes exportar el listado a CSV.',
          'Los movimientos permiten anotar una entrada (llegó mercadería) u otra salida, con fecha, cantidad y una nota. Así el stock no depende solo de las ventas: también de lo que entró del proveedor o de lo que se malogró.',
        ],
      },
      {
        h2: 'Cómo usarlo en la práctica',
        paragraphs: [
          'Empieza por los productos que más rotan o por los que más duele que se acaben: arroz, aceite, bebidas, el tornillo que siempre piden, la talla que se va primero. No hace falta contar todo el primer día si eso te frena.',
          'Cuando llegue el proveedor, registra la entrada antes de guardar las cajas. Cuando alguien pida “lo de siempre”, el stock te dice si todavía hay. Si el punto de venta avisa que no hay suficiente, evitas vender algo que no está.',
          'El resumen no predice el futuro. Te muestra lo que registraste. Si nadie anota la entrada, el sistema va a creer que tienes menos de lo real.',
        ],
      },
      {
        h2: 'En qué plan está',
        paragraphs: [
          'El control de inventario está en Negocio Pequeño (S/ 39 al mes + IGV, hasta 300 productos) y en Empresa (S/ 79 al mes + IGV, hasta 700). Emprendedor (S/ 15 + IGV) es para el catálogo y los pedidos por WhatsApp, hasta 50 productos, sin este módulo de inventario en la tabla de planes.',
          'También puedes llevar proveedores y órdenes de compra desde el panel, y las cuentas por cobrar si vendes fiado. Esas pantallas están en el mismo panel del negocio.',
          trial,
        ],
      },
      {
        h2: 'Lo que no debes esperar',
        paragraphs: [
          'No hay lector de código de barras incluido ni una promesa de conteo automático de góndola. Puedes guardar un SKU en el producto para reconocerlo, y buscarlo por nombre en el punto de venta.',
          'Tampoco arma la declaración a SUNAT ni el kardex legal. Es un control operativo para comprar y vender con menos sorpresas.',
        ],
      },
    ],
    faqs: [
      { q: '¿El inventario está en la prueba?', a: 'La prueba dura 15 días y no pide tarjeta. En la tabla de precios, el inventario corresponde a Negocio Pequeño y Empresa. Revisa los planes antes de asumir que el plan de S/ 15 lo incluye.' },
      { q: '¿Puedo pasar mis productos desde Excel?', a: 'En productos hay importación desde hoja de cálculo. Si llegas al tope del plan, el sistema avisa que alcanzaste el límite y no sigue cargando de más.' },
      { q: '¿El stock se descuenta solo con el pedido de WhatsApp?', a: 'El descuento automático descrito aquí ocurre al registrar la venta en el punto de venta. Un pedido por WhatsApp lo confirmas tú; conviene pasarlo a venta cuando ya está cerrado para que el stock cuadre.' },
      { q: '¿Sirve si tengo varios miles de ítems?', a: 'Empresa admite hasta 700 productos. Si tu catálogo es más grande, este límite no te alcanza y conviene decirlo antes de migrar.' },
    ],
    related: [
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/ferreterias', label: 'Ferreterías' },
      { href: '/bodegas', label: 'Bodegas' },
      { href: '/blog/control-de-ventas-bodega', label: 'Guía de control de ventas' },
    ],
  },
  {
    path: '/cobros-yape-plin',
    h1: 'Cobra con Yape y Plin en tu catálogo y en tu caja',
    kicker: 'Yape y Plin',
    lede: 'WowSmart te deja mostrar tu número y tu QR de Yape o Plin en el catálogo, y anotar en el punto de venta que esa venta se cobró por ahí. El dinero entra a tu Yape o a tu Plin. Nosotros no retenemos el pago del cliente ni cobramos comisión por ese yapeo.',
    sections: [
      {
        h2: 'Cómo lo ve el cliente en la tienda',
        paragraphs: [
          'Si en la configuración del negocio guardaste el número y, si quieres, la imagen del QR, el catálogo ofrece pagar con Yape y con Plin. El cliente abre el QR, yapea a tu número y el pedido sigue saliendo por WhatsApp con el detalle y, si corresponde, la línea del Yape o Plin del negocio.',
          'Eso no confirma solo que el dinero llegó. Como en cualquier yapeo, tú revisas tu app y recién ahí das por pagado el pedido. Si el cliente cierra el mensaje y no paga, el pedido igual pudo haberse enviado: confírmalo antes de separar el producto.',
        ],
      },
      {
        h2: 'Cómo se anota en el punto de venta',
        paragraphs: [
          'Al cobrar, los medios incluyen Yape y Plin, además de efectivo, transferencia, tarjeta, mixto, crédito y vale. Eliges Yape o Plin y la venta queda registrada con ese medio. No se conecta a la cuenta de Yape para jalar el voucher: eres tú quien constata el pago y lo anota.',
          'En efectivo, el punto de venta calcula el vuelto. En Yape o Plin el vuelto normalmente no aplica. Si te pagan una parte en efectivo y otra por Yape, puedes usar el medio mixto y dejar la nota clara para cuadrar después.',
        ],
      },
      {
        h2: 'Qué no es este cobro',
        paragraphs: [
          'No es Culqi, ni Izipay, ni una pasarela que procese la tarjeta del comprador. En el checkout de la suscripción de WowSmart, la tarjeta por Izipay está marcada como próximamente y no está activa. Tu cliente te paga a ti.',
          'Tampoco emitimos la boleta de ese yapeo. Si tu negocio debe dar boleta o factura electrónica, la emites por tu medio actual. WowSmart no está integrado a SUNAT.',
          'La suscripción de WowSmart sí se puede pagar con Yape o Plin cuando corresponde pagar el plan. Eso es otro pago: el de tu mensualidad, no el de la venta a tu cliente.',
        ],
      },
      {
        h2: 'Buenas prácticas en el local',
        paragraphs: [
          'Usa el QR del negocio, no el QR personal de alguien que ya no trabaja contigo. Si cambias de número, actualízalo en la configuración para que el catálogo no muestre el anterior. En el mostrador, espera a ver el abono antes de entregar, sobre todo en pedidos grandes.',
          'El plan Emprendedor ya puede mostrar el catálogo. El punto de venta, donde anotas el medio de pago de la venta de mostrador, está en Negocio Pequeño y Empresa. ' + trial,
        ],
      },
    ],
    faqs: [
      { q: '¿WowSmart se queda con un porcentaje del Yape?', a: 'No. El yapeo va a tu número. Nosotros no somos intermediarios de ese dinero.' },
      { q: '¿Puedo poner solo Yape, sin Plin?', a: 'Sí. Se muestra el botón del medio que hayas configurado. Si solo cargas Yape, no aparece Plin, y al revés.' },
      { q: '¿El QR se genera solo?', a: 'Tú subes la imagen de tu QR y escribes el número. WowSmart los muestra en el catálogo; no crea la cuenta de Yape por ti.' },
      { q: '¿Sirve para cobrar la suscripción de WowSmart?', a: 'La suscripción se puede pagar con Yape o Plin. Es un pago distinto al de tus clientes. La tarjeta por Izipay aún no está disponible.' },
    ],
    related: [
      { href: '/tienda-online', label: 'Tienda online' },
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/blog/como-cobrar-con-yape-y-plin', label: 'Guía de cobros' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/fidelizacion',
    h1: 'Programa de fidelización de clientes, con tarjeta en Google Wallet',
    kicker: 'Fidelización',
    lede: 'La fidelización de WowSmart premia a quien vuelve a comprar: puntos, niveles, premios, cupones y una tarjeta de puntos que el cliente consulta con su WhatsApp. Si Google Wallet está activo en la cuenta, puede guardar esa tarjeta en el celular.',
    sections: [
      {
        h2: 'Cómo se ganan los puntos',
        paragraphs: [
          'Los puntos se otorgan cuando el pedido queda en estado Pagado o Entregado, no cuando alguien solo lo miró. Tú defines cuántos puntos vale cada sol y los niveles. El programa trae la idea de niveles Bronce, Plata y Oro, con un beneficio por nivel, y puedes ajustar los umbrales.',
          'Hay premios para canjear, cupones (incluidos de cumpleaños) y retos. El panel muestra cuántos miembros tienes, cuántos puntos diste en el mes, cuántos canjes hubo y cuántos puntos siguen sin canjear.',
        ],
      },
      {
        h2: 'La tarjeta del cliente',
        paragraphs: [
          'El cliente abre “Mi tarjeta”, escribe su WhatsApp y el código de su último pedido. Ahí ve sus puntos. Si la opción de Google Wallet está habilitada en tu cuenta, aparece el botón Agregar a Google Wallet. Si figura pendiente de activar, la tarjeta web igual puede usarse, pero el pase de Wallet todavía no.',
          'Wallet no está encendido solo por crear la cuenta: depende de que esté habilitado. No prometas en tu local “ya tienes la tarjeta en Google” hasta ver el botón activo. En el plan Empresa, además, puedes registrar tiendas físicas y una oferta por cercanía: en Android, Google puede avisar al cliente que guardó la tarjeta cuando pasa cerca, y también puedes enviar el aviso a la tarjeta (con un tope de avisos al día). En la web, la oferta se ve si la persona abre tu catálogo cerca de la tienda y dio permiso de ubicación. Con el navegador cerrado, la página no sabe dónde está.',
        ],
      },
      {
        h2: 'En qué plan está',
        paragraphs: [
          'La fidelización publicada corresponde a Negocio Pequeño (S/ 39 al mes + IGV) y Empresa (S/ 79 al mes + IGV). Durante la prueba gratuita el programa también se puede activar, porque la prueba no exige el plan de pago todavía. Cuando la prueba termina, hace falta uno de esos dos planes para seguir.',
          'Emprendedor no incluye fidelización en la tabla de precios. Los cupones y las alertas por cercanía de la tabla están en Empresa. ' + trial,
        ],
      },
      {
        h2: 'Cómo no quemar el programa',
        paragraphs: [
          'Empieza con una regla simple: por ejemplo 1 punto por sol, y un premio que sí puedes cumplir (un producto concreto, no “lo que quieras”). Anota el premio en el catálogo o díselo al cajero para que no se entere el cliente antes que tú.',
          'Los puntos no reemplazan una boleta. Siguen siendo un beneficio de tu tienda. Y no inventes una cantidad de clientes: el panel muestra los que de verdad se registraron.',
        ],
      },
    ],
    faqs: [
      { q: '¿La tarjeta de Google Wallet sale sola?', a: 'Solo si Google Wallet está habilitado en la cuenta. Si está pendiente, el cliente igual puede ver sus puntos en la página, sin el botón de Wallet.' },
      { q: '¿El cliente necesita una aplicación de WowSmart?', a: 'No. Entra a la página de su tarjeta. Wallet, cuando está activo, usa la aplicación de Google que la persona ya tenga.' },
      { q: '¿Puedo dar puntos por un pedido que todavía no pago?', a: 'No deberían salir: los puntos se calculan al marcar el pedido como Pagado o Entregado.' },
      { q: '¿Está en el plan de S/ 15?', a: 'No. En la tabla, la fidelización y Google Wallet están en Negocio Pequeño y Empresa. En los 15 días de prueba sí se puede activar el programa.' },
    ],
    related: [
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/precios', label: 'Precios' },
      { href: '/minimarkets', label: 'Minimarkets' },
      { href: '/tiendas-de-ropa', label: 'Tiendas de ropa' },
    ],
  },
  {
    path: '/bodegas',
    h1: 'Sistema para bodegas: ventas, stock y pedidos por WhatsApp',
    kicker: 'Bodegas',
    lede: 'Una bodega en Perú vende rápido, fía a los vecinos y se queda sin aceite justo el domingo. WowSmart junta el catálogo para el barrio, y en el plan Negocio Pequeño el punto de venta y el inventario, para que el cuaderno deje de ser la única copia de la verdad.',
    sections: [
      {
        h2: 'El mostrador',
        paragraphs: [
          'En el punto de venta buscas “arroz” o “gaseosa”, agregas la cantidad y cobras. Si te pagan en efectivo, calculas el vuelto. Si te yapean, anotas Yape. Si se lo llevan fiado, la venta puede quedar en crédito y el saldo pasa a Cuentas por cobrar, con lo pendiente y lo vencido.',
          'Eso está en Negocio Pequeño (S/ 39 al mes + IGV, hasta 300 productos y 3 usuarios) y en Empresa (S/ 79 + IGV, hasta 700). Sirve si atienden dos personas: el plan Negocio permite hasta 3 usuarios.',
        ],
      },
      {
        h2: 'El pedido del barrio',
        paragraphs: [
          'Mucha bodega ya recibe listas por WhatsApp. El catálogo les da un enlace con precios y foto, para que no te pregunten “¿a cómo está?” de cada cosa. El pedido llega armado a tu WhatsApp. Tú confirmas si hay stock y si el delivery entra en tu zona.',
          'El catálogo y el QR están desde el plan Emprendedor (S/ 15 + IGV, hasta 50 productos). Si tu bodega tiene más ítems y quieres caja e inventario, el plan que corresponde es Negocio Pequeño o Empresa. No cobramos comisión por esos pedidos.',
        ],
      },
      {
        h2: 'Stock de lo que sí rota',
        paragraphs: [
          'No hace falta inventariar el primer día los cien productos de limpieza. Empieza por abarrotes, bebidas y lo que se acaba: cuando el punto de venta descuenta, ves qué reponer antes de que el cliente te lo pida y ya no haya.',
          'Registra la entrada cuando llega el distribuidor. Si no la anotas, el stock miente. Hay proveedores y compras en el panel para no guardar el pedido solo en un papel.',
        ],
      },
      {
        h2: 'Lo que la bodega sigue haciendo fuera de WowSmart',
        paragraphs: [
          'La boleta electrónica, si la das, no sale de WowSmart. No estamos conectados a SUNAT. El comprobante lo emites con tu método de siempre. Tampoco repartimos nosotros: el recorrido del barrio lo sigues haciendo tú.',
          trial + ' Puedes crear la bodega con productos de ejemplo de tienda y cambiarlos por los tuyos.',
        ],
      },
    ],
    faqs: [
      { q: '¿Reemplaza el cuaderno de fiados?', a: 'Cuentas por cobrar guarda saldos pendientes y vencidos. Sirve como registro. No cobra solo al vecino: el cobro lo haces tú.' },
      { q: '¿Cuántos productos entran?', a: 'Emprendedor hasta 50, Negocio Pequeño hasta 300, Empresa hasta 700. Si te pasas, el sistema avisa el límite del plan.' },
      { q: '¿Puedo cobrar con Yape en la bodega?', a: 'Sí. Muestras tu QR en el catálogo y anotas el Yape en el punto de venta. El dinero entra a tu Yape, no a WowSmart.' },
      { q: '¿Necesito una caja registradora?', a: 'No. Usas el celular o la computadora. Una impresora de tickets no viene incluida.' },
    ],
    related: [
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/inventario', label: 'Inventario' },
      { href: '/blog/control-de-ventas-bodega', label: 'Guía: control de ventas' },
      { href: '/minimarkets', label: 'Minimarkets' },
    ],
  },
  {
    path: '/minimarkets',
    h1: 'Programa para minimarket: caja, stock y catálogo',
    kicker: 'Minimarkets',
    lede: 'Un minimarket tiene más ítems que una bodega chica y más de una persona en caja. WowSmart cubre el punto de venta, el inventario, el resumen del día y, si quieres, el catálogo para pedidos de último minuto por WhatsApp.',
    sections: [
      {
        h2: 'La caja en hora punta',
        paragraphs: [
          'El punto de venta busca el producto, arma el ticket y registra el medio de pago: efectivo con vuelto, Yape, Plin, transferencia o mixto. Puedes indicar qué vendedor atendió y en qué caja (por ejemplo Caja Principal). Si el stock no alcanza, no deja seguir con esa cantidad.',
          'Negocio Pequeño admite hasta 3 usuarios, para que no compartan una sola clave. Empresa suma más capacidad de productos (700), reportes avanzados y roles. Los precios son S/ 39 y S/ 79 al mes, más IGV.',
        ],
      },
      {
        h2: 'Qué mirar al cierre',
        paragraphs: [
          'El resumen del negocio muestra ventas del día, gastos del día y utilidad del día, además de históricos. Es el total de lo registrado, no un conteo físico de la gaveta. Si quieres cuadrar la gaveta, compara ese total de efectivo con lo que contaste. Los gastos del local (bolsas, recargas, menudeo) se anotan en Gastos para que la utilidad no sea solo “lo que entró”.',
          'El inventario marca lo que está bajo. En un minimarket eso suele ser lácteos, bebidas y abarrotes de alta rotación. Exporta a CSV si tu contador te pide el listado.',
        ],
      },
      {
        h2: 'El canal de WhatsApp sin perder la caja',
        paragraphs: [
          'El catálogo sirve para el cliente que escribe “mándame esto” en vez de entrar. El pedido llega por WhatsApp. Cuando lo entregas y lo cobras, regístralo en el punto de venta para que el stock y la caja no se queden solo en el chat.',
          'No hay comisión por ese pedido. Tampoco hay reparto incluido ni boleta SUNAT. El minimarket sigue emitiendo sus comprobantes como ya lo hace.',
        ],
      },
      {
        h2: 'Fidelización, si te interesa el cliente que vuelve',
        paragraphs: [
          'En Negocio Pequeño y Empresa puedes activar puntos cuando el pedido está pagado o entregado, y una tarjeta que el cliente consulta con su WhatsApp. Google Wallet se muestra si está habilitado en la cuenta. En Empresa puedes además preparar una oferta cuando la persona pasa cerca de la tienda, con los límites que Google y el navegador permiten.',
          trial,
        ],
      },
    ],
    faqs: [
      { q: '¿Cuántas cajas puedo tener?', a: 'El punto de venta tiene selector de caja, por ejemplo Caja Principal. No es un sistema de diez cajas de supermercado con turno fiscal. Para un minimarket de barrio, el registro por caja y por vendedor es el uso previsto.' },
      { q: '¿El plan de S/ 15 alcanza?', a: 'Alcanza para catálogo, WhatsApp y QR, hasta 50 productos y 1 usuario. Un minimarket con inventario y punto de venta necesita Negocio Pequeño o Empresa.' },
      { q: '¿Lee códigos de barras?', a: 'No incluye un lector. Buscas el producto por nombre. Puedes guardar un SKU para identificarlo.' },
      { q: '¿Hay reportes?', a: 'Sí. Negocio Pequeño incluye reportes de ventas. Empresa indica reportes avanzados en la tabla de precios.' },
    ],
    related: [
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/inventario', label: 'Inventario' },
      { href: '/bodegas', label: 'Bodegas' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/restaurantes',
    h1: 'Punto de venta para restaurantes y carta digital con QR',
    kicker: 'Restaurantes',
    lede: 'Para un restaurante o una cafetería, WowSmart sirve como carta digital: platos con foto y precio, categorías y un QR para la mesa o el mostrador. El pedido llega por WhatsApp. Si además quieres registrar la venta en caja, el punto de venta está en los planes Negocio Pequeño y Empresa.',
    sections: [
      {
        h2: 'La carta que el cliente abre solo',
        paragraphs: [
          'Cargas platos, bebidas y precios. Puedes usar categorías (entradas, fondos, bebidas). Si algo se acabó, el stock en cero muestra el producto como agotado. El cliente arma el pedido y te lo manda por WhatsApp, con el total y el IGV del 18% desglosado en el mensaje.',
          'El QR se comparte desde el panel. Lo imprimes y lo dejas en la mesa o en el counter. No hace falta que te dicten la carta. El enlace también se manda al delivery del barrio, que no es un courier integrado: el reparto lo coordinas tú.',
        ],
      },
      {
        h2: 'El salón y la caja',
        paragraphs: [
          'El punto de venta registra lo que salió por mostrador: buscas el plato, cobras en efectivo (con vuelto), Yape, Plin u otro medio, y queda la venta del día. El resumen muestra ventas, gastos y utilidad del día. Útil para ver si el turno dejó algo después de anotar los gastos.',
          'Ese punto de venta no es un mapa de mesas ni un comandero de cocina con pantallas por estación. No divide la cuenta en diez partes ni controla tiempos de cocción. Si necesitas eso, este sistema se te va a quedar corto y es mejor decirlo ahora.',
        ],
      },
      {
        h2: 'Precios y prueba',
        paragraphs: [
          'La carta digital y los pedidos por WhatsApp entran desde Emprendedor (S/ 15 al mes + IGV, hasta 50 productos). Un restaurante con carta corta puede empezar ahí. El punto de venta y el inventario están en Negocio Pequeño (S/ 39 + IGV) y Empresa (S/ 79 + IGV).',
          'Al crear el negocio puedes elegir el rubro Restaurante / comida y cargar tres platos de ejemplo para editar, no para publicar tal cual. ' + trial,
        ],
      },
      {
        h2: 'Comprobantes y delivery',
        paragraphs: [
          'WowSmart no emite boleta ni factura electrónica de SUNAT. Si tu restaurante ya usa otro sistema para el comprobante, puedes seguir usándolo y llevar en WowSmart la carta y el registro de ventas. No integramos Rappi, PedidosYa ni similares: el canal es tu WhatsApp y tu salón.',
        ],
      },
    ],
    faqs: [
      { q: '¿La carta funciona sin que el cliente se registre?', a: 'Sí. Escanea el QR, mira los platos y envía el pedido por WhatsApp.' },
      { q: '¿Puedo ocultar un plato que se acabó?', a: 'Si el stock queda en cero, el botón del catálogo pasa a agotado. También puedes editar o quitar el producto.' },
      { q: '¿Controla mesas?', a: 'No. No hay plano de mesas ni comanda por estación. Registra productos, pedidos por WhatsApp y ventas en el punto de venta.' },
      { q: '¿Sale la boleta?', a: 'No. El comprobante electrónico no lo emite WowSmart.' },
    ],
    related: [
      { href: '/catalogo-digital', label: 'Catálogo digital' },
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/cobros-yape-plin', label: 'Yape y Plin' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/ferreterias',
    h1: 'Sistema para ferreterías: productos, stock y punto de venta',
    kicker: 'Ferreterías',
    lede: 'Una ferretería no se administra con la memoria: hay demasiados ítems parecidos y el precio cambia cuando entra mercadería. WowSmart te deja catalogarlos, buscarlos en el punto de venta y ver qué se está acabando, dentro del límite de productos de tu plan.',
    sections: [
      {
        h2: 'Productos que se parecen',
        paragraphs: [
          'Cada producto tiene nombre, descripción, precio, categoría, foto si la tienes, stock y un SKU opcional. Las variantes sirven cuando el mismo ítem tiene opciones (medida, color, presentación). En el punto de venta buscas por nombre en vez de recorrer un Excel en el celular.',
          'Empresa admite hasta 700 productos. Negocio Pequeño, hasta 300. Si tu ferretería pasa de 700 ítems activos, el tope del plan no alcanza. Emprendedor se queda en 50 y no incluye el inventario ni el punto de venta de la tabla.',
        ],
      },
      {
        h2: 'Stock y compras',
        paragraphs: [
          'El inventario muestra ítems, stock bajo y valor, y deja anotar entradas y salidas. Cuando el distribuidor deja el pedido, registras la entrada. Cuando vendes en caja, el stock baja. Hay una sección de proveedores y órdenes de compra para no depender del chat con el vendedor.',
          'Eso no sustituye un inventario de almacén con ubicaciones de estante ni un lector de barras. Es el control de cantidades y de reposición.',
        ],
      },
      {
        h2: 'El mostrador y el WhatsApp del maestro',
        paragraphs: [
          'En caja anotas efectivo, Yape, Plin, transferencia o fiado (crédito, y luego Cuentas por cobrar). El vuelto se calcula en efectivo. El maestro que escribe “pásame la lista” puede usar tu catálogo para ver precios y mandar el pedido a tu WhatsApp, sin comisión por venta.',
          'Confirma medidas y stock antes de separar: el catálogo muestra lo último que cargaste. Si el precio del proveedor subió y no lo actualizaste, vas a vender al precio viejo.',
        ],
      },
      {
        h2: 'Límites honestos',
        paragraphs: [
          'No emitimos guía, factura ni boleta de SUNAT. No cotizamos obras ni armamos un presupuesto con partidas de construcción. El resumen del día te dice cuánto registraste en ventas y gastos.',
          'Los precios del sistema son S/ 15, S/ 39 y S/ 79 al mes sin IGV. ' + trial,
        ],
      },
    ],
    faqs: [
      { q: '¿Hasta cuántos productos?', a: '50 en Emprendedor, 300 en Negocio Pequeño y 700 en Empresa. El punto de venta y el inventario están en los dos últimos.' },
      { q: '¿Puedo cargar desde Excel?', a: 'Sí, hay importación de productos. Si superas el límite del plan, los que no entran se rechazan con el aviso de límite.' },
      { q: '¿Maneja precios por mayor y menor?', a: 'Puedes usar precio y precio de oferta. No hay una lista de precios distinta por tipo de cliente (mayorista y menudeo) como módulo aparte.' },
      { q: '¿Incluye lector de barras?', a: 'No. La búsqueda es por nombre. El SKU se puede guardar en el producto como referencia.' },
    ],
    related: [
      { href: '/inventario', label: 'Inventario' },
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/precios', label: 'Precios' },
      { href: '/bodegas', label: 'Bodegas' },
    ],
  },
  {
    path: '/tiendas-de-ropa',
    h1: 'Sistema para tienda de ropa y boutique',
    kicker: 'Tiendas de ropa',
    lede: 'Una tienda de ropa necesita mostrar la prenda, la talla y el precio sin responder el mismo inbox todo el día. WowSmart arma ese catálogo, recibe el pedido por WhatsApp y, en los planes con punto de venta, registra la venta del probador y el stock.',
    sections: [
      {
        h2: 'El catálogo que mandas por WhatsApp',
        paragraphs: [
          'Publicas la prenda con foto, precio y, si está en oferta, el precio rebajado. Las variantes del producto sirven para talla o color: el cliente elige la opción al pedir. El carrito arma el mensaje y lo envía a tu WhatsApp. No hay comisión por esa venta.',
          'Compartes el enlace en historias, en la biografía y en un QR dentro de la tienda. Quien está en el local puede mirar otras prendas sin sacar todo del perchero. Quien está en su casa ve lo mismo, con el stock que hayas cargado.',
        ],
      },
      {
        h2: 'Tallas y stock',
        paragraphs: [
          'Conviene un producto por modelo y las tallas como variantes, o un ítem por talla si prefieres controlar el stock de cada una por separado. El inventario del plan Negocio Pequeño o Empresa te muestra lo que está bajo, para reponer la talla que se va y no la que se queda.',
          'Emprendedor llega a 50 productos. Una boutique chica puede entrar. Si cada color y talla es un producto distinto, 50 se acaban pronto y toca Negocio Pequeño (300) o Empresa (700).',
        ],
      },
      {
        h2: 'Caja y clientes que vuelven',
        paragraphs: [
          'En el punto de venta registras la venta del mostrador, el medio de pago (efectivo, Yape, Plin, tarjeta anotada, transferencia) y el vuelto si fue en efectivo. El medio “tarjeta” no procesa el plástico: solo deja constancia de cómo te pagaron.',
          'La fidelización, en Negocio Pequeño y Empresa, da puntos cuando la venta está pagada o entregada. Útil para la clienta que vuelve cada temporada. La tarjeta de Google Wallet aparece si está habilitada. No inventes reseñas ni un “ranking”: el programa muestra a quienes de verdad sumaron puntos.',
        ],
      },
      {
        h2: 'Lo que sigue en tus manos',
        paragraphs: [
          'Los cambios y las tallas que no quedan bien los conversas tú. WowSmart no tiene un módulo de devoluciones con políticas automáticas ni una pasarela de pago. El envío a provincia lo coordinas por WhatsApp. La boleta, si la emites, no sale de aquí: no hay facturación electrónica SUNAT.',
          trial,
        ],
      },
    ],
    faqs: [
      { q: '¿Puedo mostrar tallas?', a: 'Sí. El producto acepta variantes, por ejemplo talla o color, y el cliente elige la opción en el catálogo.' },
      { q: '¿Cobran comisión por la ropa que venda?', a: 'No. La suscripción es el plan mensual. Tus ventas se quedan en tu Yape, tu Plin o tu caja.' },
      { q: '¿Sirve para una tienda con local y WhatsApp?', a: 'Sí. El mismo catálogo se comparte por enlace y el punto de venta registra lo que se vende en el local, en Negocio Pequeño o Empresa.' },
      { q: '¿Hay probador virtual o sesión de fotos?', a: 'No. Tú subes las fotos que ya tengas. No generamos modelos ni un lookbook automático.' },
    ],
    related: [
      { href: '/catalogo-digital', label: 'Catálogo digital' },
      { href: '/tienda-online', label: 'Tienda online' },
      { href: '/fidelizacion', label: 'Fidelización' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/precios',
    h1: 'Precios de WowSmart, en soles y sin letra chica',
    kicker: 'Precios',
    lede: 'Tres planes mensuales, publicados en soles y sin IGV. Puedes probar 15 días sin tarjeta. Si eliges el año, el descuento es 20% sobre el precio mensual sin IGV y se paga de una sola vez por los 12 meses. No hay comisión por las ventas de tu negocio.',
    sections: [
      {
        h2: 'Los tres planes',
        paragraphs: [
          'Emprendedor cuesta S/ 15 al mes (S/ 17.70 con IGV). Incluye tienda online, catálogo digital, pedidos por WhatsApp, código QR, gestión básica de clientes y personalización básica. Hasta 50 productos y 1 usuario. No incluye punto de venta, inventario ni fidelización.',
          'Negocio Pequeño cuesta S/ 39 al mes (S/ 46.02 con IGV). Suma punto de venta, control de inventario, caja diaria, CRM, reportes de ventas, pagos con Yape y Plin, programa de fidelización y tarjeta en Google Wallet. Hasta 300 productos y 3 usuarios. En la tabla es el plan marcado como el más usado por tiendas con venta diaria.',
          'Empresa cuesta S/ 79 al mes (S/ 93.22 con IGV). Incluye lo de Negocio Pequeño y, además, alertas de ofertas al pasar cerca de la tienda, varias sucursales en el mapa, cupones, reportes avanzados, roles y permisos, multiusuarios y soporte prioritario. Hasta 700 productos. La tabla también menciona dominio personalizado: si lo vas a necesitar, confírmalo con nosotros antes de contratar, porque no está descrito como un ajuste que actives solo desde el panel.',
        ],
      },
      {
        h2: 'IGV y plan anual',
        paragraphs: [
          'Los precios de la tabla están sin IGV, igual que en el pago: al cobrar la suscripción se suma 18%. Un mes de Emprendedor son S/ 17.70, de Negocio Pequeño S/ 46.02 y de Empresa S/ 93.22, con el redondeo a dos decimales.',
          'El plan anual aplica 20% de descuento al precio mensual sin IGV: S/ 12, S/ 31.20 y S/ 63.20 al mes, pagados juntos por 12 meses (S/ 144, S/ 374.40 y S/ 758.40 sin IGV). El IGV se calcula sobre ese total. Puedes ver el cambio mensual/anual en la tabla de abajo; los números salen del mismo cálculo que usa la portada.',
        ],
      },
      {
        h2: 'La prueba y cómo se paga',
        paragraphs: [
          trial + ' No pedimos tarjeta para empezarla. Cuando decides seguir, la suscripción se puede pagar con Yape o Plin. El pago con tarjeta por Izipay aparece como próximamente y todavía no está activo.',
          'Puedes cancelar la renovación. Las preguntas de la portada explican que no hay un contrato forzoso y que, si no pagas a tiempo, hay un periodo de gracia de 3 días antes de pasar al plan gratuito, sin borrar tus datos. Los detalles están en los términos.',
        ],
      },
      {
        h2: 'Cómo elegir sin pagarte de más',
        paragraphs: [
          'Si solo quieres que te pidan por WhatsApp y tienes menos de 50 productos, Emprendedor alcanza. Si vas a cobrar en el mostrador y controlar stock, Negocio Pequeño. Si necesitas más productos, cupones, varias sucursales en el mapa o más usuarios, Empresa.',
          'Ningún plan emite boleta electrónica de SUNAT. Si ese es el requisito principal de tu contador, WowSmart no lo cubre.',
        ],
      },
    ],
    faqs: [
      { q: '¿Los precios incluyen IGV?', a: 'No. S/ 15, S/ 39 y S/ 79 son sin IGV. Con 18% quedan en S/ 17.70, S/ 46.02 y S/ 93.22 al mes.' },
      { q: '¿Hay un plan gratis para siempre?', a: 'No. Hay 15 días de prueba sin tarjeta. Después se elige un plan de pago. Si no pagas, la cuenta puede pasar a un plan gratuito con menos funciones, sin perder los datos, como se explica en las preguntas de la portada.' },
      { q: '¿Puedo cambiar de plan?', a: 'Sí. Desde la portada se indica que el cambio de plan se hace desde el panel y que se cobra la diferencia proporcional del ciclo. El checkout de cada plan está enlazado en la tabla.' },
      { q: '¿El dominio personalizado ya se activa solo?', a: 'Figura en la lista del plan Empresa. Antes de contratar por eso, escríbenos por WhatsApp y lo confirmamos para tu caso. No lo presentes a tus clientes como algo que se enciende con un clic si aún no lo ves en tu panel.' },
    ],
    related: [
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/catalogo-digital', label: 'Catálogo digital' },
      { href: '/fidelizacion', label: 'Fidelización' },
      { href: '/bodegas', label: 'Bodegas' },
    ],
  },
  {
    path: '/blog/control-de-ventas-bodega',
    h1: 'Cómo llevar el control de ventas de tu bodega sin cuaderno',
    kicker: 'Guía',
    lede: 'El cuaderno funciona hasta que se moja, se pierde o no cuadra con la gaveta. Esta guía es el orden mínimo para una bodega: qué anotar en cada venta, cómo ver lo que se acaba y cómo cerrar el día. WowSmart puede llevar ese registro; la boleta de SUNAT no sale de aquí.',
    sections: [
      {
        h2: 'Por qué el cuaderno se rompe justo en la hora punta',
        paragraphs: [
          'En la bodega se vende de a uno, se fía al vecino y a la vez llega el distribuidor. El cuaderno queda para “después” y el después es el domingo, cuando ya no recuerdas si el aceite salió a las 2 o a las 6. El problema no es la falta de ganas: es que anotar con calma y atender no caben en el mismo minuto.',
          'Un registro útil cabe en cuatro datos: qué salió, cuántos, a cómo, y cómo te pagaron. Si fue fiado, el nombre y el saldo. Si no tienes esos cuatro, no puedes saber si el día dejó ganancia o solo movimiento.',
        ],
      },
      {
        h2: 'Qué anotar en cada venta',
        paragraphs: [
          'Producto y cantidad. Precio de venta, no el costo (el costo lo guardas aparte para saber la ganancia). Medio de pago: efectivo, Yape, Plin o fiado. Si fue efectivo, cuánto te dieron y cuánto devolviste, porque el vuelto mal dado es plata que no vuelve.',
          'En WowSmart eso es el punto de venta: buscas el producto, armas el ticket, eliges el medio y, en efectivo, escribes el monto recibido. La venta queda en el día. El plan que incluye ese punto de venta es Negocio Pequeño (S/ 39 al mes + IGV) o Empresa (S/ 79 + IGV).',
        ],
        bullets: [
          'No dejes el fiado solo en la memoria. Anótalo como crédito y revisa Cuentas por cobrar.',
          'No mezcles el yapeo personal con el de la bodega. Usa el número del negocio.',
          'Si el producto no está en la lista, créalo en el momento con el precio de hoy, no “después”.',
        ],
      },
      {
        h2: 'El stock de lo que sí duele que se acabe',
        paragraphs: [
          'Contar toda la bodega un lunes en la mañana suele quedar a medias. Empieza por veinte productos: los que más salen y los que más margen te dejan. Anota cuántos hay. Cada venta los baja. Cada compra al distribuidor los sube, el mismo día, no cuando “haya tiempo”.',
          'El inventario de WowSmart muestra lo que está bajo y deja registrar entradas y salidas. Si no registras la entrada, vas a creer que te robaron lo que en realidad llegó y no se anotó. El tope es 300 productos en Negocio Pequeño y 700 en Empresa.',
        ],
      },
      {
        h2: 'Cómo cerrar el día en pocos minutos',
        paragraphs: [
          'Separa tres montos: lo que el sistema dice que entró en efectivo, lo que entró por Yape o Plin (revísalo en el celular del negocio) y lo que quedó fiado. Cuenta la gaveta. La diferencia, si la hay, es lo que hay que explicar: un vuelto de más, un gasto de bolsas que no anotaste, un yapeo que marcaste como efectivo.',
          'Anota los gastos del día (recarga, bolsa, menudeo) para que la utilidad no sea “todo lo que cobré”. El resumen de WowSmart separa ventas del día, gastos del día y utilidad del día. Ese número es tan bueno como lo que registraste. No reemplaza contar los billetes.',
        ],
      },
      {
        h2: 'El pedido por WhatsApp también es una venta',
        paragraphs: [
          'Si atiendes listas por el celular, ese dinero tiene que entrar al mismo control. Un catálogo con precios evita el “¿a cómo está?” y deja el pedido escrito. Cuando lo entregas, regístralo en el punto de venta. Si solo vive en el chat, el stock y la caja mienten.',
          'El catálogo está desde el plan Emprendedor (S/ 15 + IGV, hasta 50 productos) y no tiene comisión por pedido. Para una bodega con más ítems y con caja, el plan que cuadra es Negocio Pequeño.',
        ],
      },
      {
        h2: 'Lo que esta guía no te resuelve',
        paragraphs: [
          'No te dice cuánto debes declarar ni emite la boleta. WowSmart no está conectado a SUNAT. Si tu régimen te pide comprobante electrónico, sigue emitiéndolo como hasta ahora y usa este registro para saber qué vendiste.',
          'Tampoco adivina robos ni errores de precio. Si vendes a un precio viejo porque no lo actualizaste, el sistema va a ser ordenado y equivocado a la vez. Una vez a la semana revisa los precios que te cambió el proveedor.',
        ],
      },
    ],
    faqs: [
      { q: '¿Puedo dejar el cuaderno desde el primer día?', a: 'Mejor un solape de una semana: anotas en el sistema y comparas con el cuaderno. Si cuadra, el cuaderno pasa a respaldo.' },
      { q: '¿El fiado se cobra solo?', a: 'No. Queda registrado el saldo. Cobrarlo sigue siendo tu conversación con el cliente.' },
      { q: '¿Necesito internet todo el día?', a: 'Para registrar en WowSmart, sí. Si se corta, anota en un papel y pásalo cuando vuelva, el mismo día.' },
      { q: '¿Cuánto cuesta probarlo?', a: '15 días sin tarjeta. Después, el plan con punto de venta e inventario es Negocio Pequeño, S/ 39 al mes más IGV.' },
    ],
    related: [
      { href: '/bodegas', label: 'Sistema para bodegas' },
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/inventario', label: 'Inventario' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/blog/catalogo-digital-whatsapp',
    h1: 'Cómo hacer un catálogo digital para vender por WhatsApp',
    kicker: 'Guía',
    lede: 'Mandar fotos sueltas funciona un día. Al mes ya no sabes qué precio dijiste ni qué talla queda. Un catálogo digital es una página con tus productos y un pedido que llega, armado, a tu WhatsApp. Así se hace con WowSmart, sin comisión por venta.',
    sections: [
      {
        h2: 'Antes de cargar el primer producto',
        paragraphs: [
          'Define el WhatsApp que va a recibir pedidos. Si usas el personal, los pedidos se mezclan con la familia y, si cambias de número, pierdes el canal. En WowSmart ese número es obligatorio al crear el negocio: sin él el catálogo no tiene a quién escribirle.',
          'Elige un nombre claro, el del local, no un apodo que solo tú entiendes. La descripción puede decir horario, zona de reparto y si el precio incluye o no el delivery. El sistema no reparte solo.',
        ],
      },
      {
        h2: 'Paso 1: crea la cuenta y el negocio',
        paragraphs: [
          'Entras a la prueba de 15 días, sin tarjeta. Pones tu nombre, correo y una contraseña de al menos 8 caracteres, y aceptas los términos. Si te pedimos confirmar el correo, el negocio todavía no está creado: el enlace de confirmación te devuelve para completar el alta.',
          'Ahí escribes el nombre del negocio, el WhatsApp y el rubro. Puedes cargar tres productos de ejemplo para ver cómo se ve, y borrarlos después. Los 15 días empiezan en este momento, no cuando solo creaste el correo.',
        ],
      },
      {
        h2: 'Paso 2: carga pocos productos, pero completos',
        paragraphs: [
          'Nombre que la gente busca (“polo básico negro”, no “modelo 4”). Precio de venta. Foto con luz, aunque sea del celular, con el producto entero. Categoría (bebidas, polos, fondos) para que no sea una lista infinita. Stock, aunque sea aproximado: si está en cero, el botón sale como agotado y no te piden lo que no hay.',
          'Si hay tallas o colores, usa variantes. Si tienes el dato en Excel, se puede importar. El plan Emprendedor admite hasta 50 productos. No intentes subir cuatrocientos el primer día si tu plan no los acepta: el sistema corta al llegar al límite.',
        ],
      },
      {
        h2: 'Paso 3: comparte el enlace y el QR',
        paragraphs: [
          'El catálogo vive en una dirección propia, del estilo wow-smart.com/c/tu-negocio. Cópiala en el estado, en la biografía y en la respuesta rápida de “pásame la carta” o “pásame los precios”. El QR se imprime y se pega en el mostrador, en la mesa o en la bolsa.',
          'Pide a alguien de confianza que haga un pedido de prueba. Revisa que el mensaje llegue al WhatsApp correcto, con cantidades y total. Si el IGV del 18% te sorprende en el mensaje, es el desglose que ve el cliente: el precio que cargaste es la base.',
        ],
      },
      {
        h2: 'Paso 4: cobra y confirma',
        paragraphs: [
          'El pedido no es un pago. Confirmas que hay stock, dices el total y, si cargaste Yape o Plin, el cliente ve tu QR. Tú verificas que el dinero entró a tu app antes de entregar. WowSmart no retiene ese dinero ni cobra un porcentaje.',
          'Si también vendes en el local, pasa el pedido cerrado al punto de venta para que el stock baje. Ese módulo está en Negocio Pequeño y Empresa, no en el plan de S/ 15.',
        ],
      },
      {
        h2: 'Errores que hacen que nadie pida',
        paragraphs: [
          'Precios desactualizados, fotos oscuras, un WhatsApp que nadie contesta, y veinte productos de prueba que nunca editaste. También prometer envío el mismo día si no puedes cumplirlo: el catálogo no te salva de eso.',
          'No digas que emites boleta electrónica si no la emites por otro medio. WowSmart no la genera. Y no publiques un “plan gratis para siempre”: la prueba son 15 días.',
        ],
      },
    ],
    faqs: [
      { q: '¿Mis clientes crean una cuenta?', a: 'No. Abren el enlace y envían el pedido por WhatsApp.' },
      { q: '¿Cuánto tardo en tener algo publicable?', a: 'Con diez productos y fotos, una tarde alcanza. El ejemplo de tres productos solo sirve para practicar.' },
      { q: '¿Puedo cambiar precios después?', a: 'Sí, cuando quieras. El enlace sigue siendo el mismo. Quien lo abra ve el precio nuevo.' },
      { q: '¿Tiene costo por pedido?', a: 'No. El costo, si sigues después de la prueba, es la suscripción del plan, desde S/ 15 al mes más IGV.' },
    ],
    related: [
      { href: '/catalogo-digital', label: 'Catálogo digital' },
      { href: '/tienda-online', label: 'Tienda online' },
      { href: '/cobros-yape-plin', label: 'Yape y Plin' },
      { href: '/precios', label: 'Precios' },
    ],
  },
  {
    path: '/blog/como-cobrar-con-yape-y-plin',
    h1: 'Cómo cobrar con Yape y Plin en tu tienda o catálogo',
    kicker: 'Guía',
    lede: 'Yape y Plin ya son la caja de muchos negocios en Perú. Esta guía explica cómo mostrarlos en tu catálogo de WowSmart, cómo anotarlos en el punto de venta y qué no hace el sistema: no recibe la plata por ti ni emite la boleta.',
    sections: [
      {
        h2: 'De quién es el dinero',
        paragraphs: [
          'El yapeo de tu cliente entra a la cuenta Yape o Plin cuyo QR mostraste. WowSmart no es un intermediario: no retiene el pago, no cobra comisión por ese cobro y no puede devolverte un yapeo que fue a otro número. Por eso el QR tiene que ser el del negocio, no el de una persona que ya no trabaja contigo.',
          'Revisa el abono en tu celular antes de entregar. Un pantallazo se puede falsificar; el movimiento en tu app, no tanto. En pedidos por encargo, separa el producto solo cuando el dinero está en tu cuenta.',
        ],
      },
      {
        h2: 'Configura el número y el QR',
        paragraphs: [
          'En la configuración del negocio hay campos para el número de Yape, el QR de Yape, el número de Plin y el QR de Plin. Llenas los que uses. Si solo trabajas con Yape, deja Plin vacío: el catálogo no mostrará ese botón.',
          'Sube una imagen nítida del QR, la que te da la propia app, no una foto movida. Escribe el número con los nueve dígitos, sin adornos. Guarda y abre tu catálogo en el celular, como lo vería un cliente, para comprobar que el QR se lee.',
        ],
      },
      {
        h2: 'Qué pasa cuando piden por el catálogo',
        paragraphs: [
          'El cliente arma el carrito, ve el subtotal, el IGV del 18% y el total, y puede abrir el QR. El pedido igual se envía por WhatsApp con el detalle. Tú contestas, confirmas y, si ya yapeó, cotejas el monto. Si el total del mensaje no coincide con el yapeo, no entregues “y después vemos”.',
          'Ese flujo no marca solo la venta como pagada dentro del punto de venta. Si llevas caja, registra la venta con el medio Yape o Plin para que el día cuadre. El punto de venta está en Negocio Pequeño (S/ 39 + IGV) y Empresa (S/ 79 + IGV).',
        ],
      },
      {
        h2: 'En el mostrador',
        paragraphs: [
          'Al cobrar, elige Yape o Plin. La venta queda con ese medio. No hay vuelto que calcular, salvo que te hayan pagado de más y tú decidas devolver la diferencia en efectivo: anótalo para que la gaveta no sobre.',
          'Si pagan mitad y mitad, usa el medio mixto y deja claro el monto de cada parte. El efectivo sigue teniendo el campo de monto recibido y vuelto. Transferencia es otro medio, distinto de Yape, para el depósito en cuenta.',
        ],
      },
      {
        h2: 'Lo que la gente confunde',
        paragraphs: [
          'Mostrar un QR no es lo mismo que tener una pasarela. WowSmart no cobra tarjetas de tus clientes. El botón “tarjeta” del punto de venta solo registra que te pagaron con tarjeta. Izipay, para la suscripción de WowSmart, está como próximamente y no está activo. Tu mensualidad, cuando toque, se puede pagar con Yape o Plin.',
          'Tampoco sale una boleta electrónica porque alguien yapeó. Si debes emitirla, hazlo con tu sistema de siempre. WowSmart no se conecta a SUNAT. Y un QR en el catálogo no impide que te escriban “yapeé” sin haber yapeado: la confirmación es tuya.',
        ],
      },
      {
        h2: 'Un orden simple para no perder yapeos',
        paragraphs: [
          'Un celular del negocio, no cinco QR de familiares. Un momento del día para cuadrar: ventas marcadas como Yape contra los movimientos de la app. Los que no coinciden se revisan ese día, no a fin de mes. Si cambias de número, actualiza el catálogo el mismo día y avisa en tu estado.',
          'Puedes probar el flujo 15 días sin tarjeta: carga el QR, hazte un pedido de prueba y confirma que el mensaje llega. Después eliges el plan según necesites solo catálogo (desde S/ 15 + IGV) o también caja.',
        ],
      },
    ],
    faqs: [
      { q: '¿WowSmart ve mi clave de Yape?', a: 'No. Solo guardas el número y la imagen del QR que tú subes. No nos conectamos a tu cuenta de Yape.' },
      { q: '¿Puedo usar el QR en el local y en el catálogo?', a: 'Sí. Es el mismo QR. En el local lo muestras tú; en el catálogo lo ve quien abre tu enlace.' },
      { q: '¿El cliente paga el IGV aparte?', a: 'El catálogo muestra el IGV del 18% en el resumen del pedido. Define tú si el precio que cargaste ya lo consideraba, y sé consistente para no cobrar dos veces.' },
      { q: '¿Esto reemplaza el voucher que me pide el contador?', a: 'No. Te deja registrar que la venta fue por Yape o Plin. El comprobante tributario, si corresponde, lo emites fuera de WowSmart.' },
    ],
    related: [
      { href: '/cobros-yape-plin', label: 'Cobros con Yape y Plin' },
      { href: '/tienda-online', label: 'Tienda online' },
      { href: '/punto-de-venta', label: 'Punto de venta' },
      { href: '/precios', label: 'Precios' },
    ],
  },
];

const byPath = new Map(DOCS.map(doc => [doc.path, doc]));

export function getDoc(path: string): Doc | undefined {
  return byPath.get(path);
}

export const BLOG_POSTS = DOCS.filter(doc => doc.path.startsWith('/blog/'));
