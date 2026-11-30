# 03 — Empresas y multitenencia

## Modelo encontrado

- **VERIFICADO EN CÓDIGO.** `companies.id` es UUID generado por PostgreSQL; `user_id` referencia `auth.users(id)`. La empresa contiene `name`, `slug`, `plan`, estado/fin de suscripción y datos de catálogo/negocio. El endpoint `/api/onboarding` requiere usuario autenticado y liga el registro al ID Auth. En modo MOCK los IDs son cadenas de ejemplo; ese formato no representa la PK UUID de Supabase. Evidencia: [migración inicial](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/supabase/migrations/20240101000000_initial_schema.sql`), [onboarding y mapeos](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/server.ts`).
- **VERIFICADO EN CÓDIGO.** Varias tablas de operación tienen `company_id` UUID y las políticas privadas consultan una empresa cuyo `user_id = auth.uid()`. El modelo es esencialmente propietario individual; no se encontró una tabla de membresía que vincule múltiples usuarios Auth y roles a una empresa.
- **VERIFICADO EN CÓDIGO.** La compatibilidad del migrador contempla instalaciones previas con `owner_id`, copia ese valor a `user_id` si corresponde y conserva ambos en transformaciones del backend. Por tanto, el estado exacto de cada instalación no se infiere del repositorio.
- **VERIFICADO EN CÓDIGO.** La lectura pública de catálogo se apoya en políticas SELECT abiertas sobre `companies` y `products`; la migración no demuestra una vista restringida por columnas. Evaluación de exposición detallada en [04_RLS_SECURITY](./04_RLS_SECURITY.md).

## Correspondencia con Digitaliza

- **DOCUMENTADO, NO VERIFICADO.** DTN define `Tenant.id`, `Business.id`, `Business.tenantId` y una relación puente `BusinessIntegrationLink`. El vínculo `business_id ↔ company_id` debe ser 1:1 por tenant, con `company_id` nulo hasta verificación/aprovisionamiento. RUC exacto habilita resolución asistida; coincidencias ambiguas requieren revisión. Evidencia: [mapeo](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/DATA_MAPPING.md`), [contratos](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/API_CONTRACTS.md`).

## Decisiones requeridas

**PENDIENTE DE VALIDACIÓN.** Confirmar si WowSmart permite varias empresas por usuario y si el RUC está almacenado en el esquema real; no aparece en la migración inicial suministrada. Confirmar unicidad y estados de slug, propietario y empresa en la base viva.

**PROPUESTA.** Mantener `tenantId` de DTN separado de `companyId` WowSmart. Crear vínculo explícito e inmutable con claves externas y restricciones únicas; nunca convertir nombre, slug o RUC en autorización. Resolver el tenant desde sesión BFF y comprobar propiedad del vínculo en cada lectura/mutación.
