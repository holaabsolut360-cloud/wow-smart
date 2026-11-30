# 06 — API y backend

## Arquitectura verificada

- **VERIFICADO EN CÓDIGO.** Aplicación React/TypeScript, servidor Express/TypeScript (`server.ts`), cliente Supabase JS y persistencia opcional/producción en Supabase. La bandera `USE_SUPABASE_DB` habilita el acceso en entorno no producción; en producción el servidor fuerza el modo Supabase. Sin ella, muchas rutas operan contra arrays en memoria `db`.
- **VERIFICADO EN CÓDIGO.** Rutas implementadas incluyen auth ping, onboarding/dashboard, empresa/catálogo, productos, pedidos, clientes, gastos, CRM, deudas, inventario, proveedores/compras, fidelización/crecimiento, soporte, tracking, pagos y panel SuperAdmin. Los handlers están en [server.ts](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/server.ts`); no hay OpenAPI publicado en el repositorio.
- **VERIFICADO EN CÓDIGO.** El dashboard llama al BFF Express (`/api/dashboard/me`); el cliente adjunta el access token desde sesión. `SupabaseService` contiene un DAL con lecturas/escrituras Supabase, pero su propio comentario lo describe como preparación y la UI utiliza API local/Express. Evidencia: [apiClient](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/services/api.ts`), [SupabaseService](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/services/supabaseService.ts`).
- **VERIFICADO EN CÓDIGO.** Rutas no implementadas responden 404 JSON (no se presume que un endpoint exista).

## Reutilización

**PROPUESTA.** Para la integración, preferir un API/BFF dedicado de servidor a servidor con allowlist de DTOs, credencial rotativa guardada solo en backend, autorización por tenant, rate limits y esquema OpenAPI/versionado. No usar el cliente React, API de catálogo pública, ni endpoints SuperAdmin como API de integración.

Las siete rutas draft de DTN bajo `/api/v1/integrations/wow-smart/...` **no aparecen implementadas** en las declaraciones de rutas WOW-SMART verificadas. Los endpoints actuales no constituyen automáticamente ese contrato; las rutas existentes de administración son para el producto, no una API de integración autorizada.

**PENDIENTE DE VALIDACIÓN.** Confirmar despliegue, base URL, versión publicada, autenticación de servicio, límites, CORS y tablas auxiliares en staging. Ningún endpoint remoto fue llamado.
