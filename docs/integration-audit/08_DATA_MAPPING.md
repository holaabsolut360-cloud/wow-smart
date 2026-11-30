# 08 — Mapeo de datos e identificadores

| Concepto | WOW-SMART verificado | Digitaliza / contrato | Evaluación |
|---|---|---|---|
| Usuario | Supabase Auth UUID; `companies.user_id` UUID | `DemoUser.id` con códigos DEMO; el usuario producción queda pendiente | No copiar IDs DEMO a producción. |
| Empresa | `companies.id` UUID; `user_id`; `name`, `slug`, `plan`, suscripción | `Business.id` DEMO, RUC, `tenantId`; puente propone `companyId` | ID compatible solo tras registro UUID; vínculo puente conserva ambos espacios de ID. |
| RUC | No está en esquema inicial revisado | RUC 11 dígitos es clave de coincidencia exacta | **PENDIENTE DE VALIDACIÓN** si existe columna/índice en BD real. No buscar por un campo no probado. |
| Suscripción | estado/plan/fin en fila empresa; pago separado referido por `company_id` en backend | contrato propone `subscriptionId` y `planCode` | No hay equivalencia demostrada para ID ni código. |
| Roles | `system_users.role` texto limitado a cuatro roles de UI; sin FK Auth | roles comerciales DTN | No hacer conversión directa. |
| Tiempo/dinero | timestamptz/DATE; NUMERIC | ISO UTC y montos PEN | Normalizar zona horaria y decimal; precisar si fechas son UTC o fecha local de negocio. |

- **VERIFICADO EN CÓDIGO.** Las transformaciones server-side convierten nombres camelCase a snake_case (`companyId` ↔ `company_id`); importes NUMERIC se convierten a número JS. En modo MOCK hay IDs timestamp/string y datos semilla, mientras la BD genera UUID. Evidencia: [tipos](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/types.ts`), [adaptadores DB](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/server.ts`).
- **DOCUMENTADO, NO VERIFICADO.** DTN define `business_id`, `company_id`, `integration_id`, `opportunity_id`, `subscription_id`; RUC exacto para encontrar, revisión para ambiguos; excluye evidencias y notas `solo_admin`. Evidencia: [DATA_MAPPING de DTN](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/DATA_MAPPING.md`).

**PROPUESTA.** Mantener una tabla puente con UUID y claves externas separadas, unicidad por tenant+business y por entorno; usar allowlist de campos, normalización RUC, estados canónicos con mapeo explícito y fechas versionadas. Evitar usar correo, slug o RUC como principal identificador de autorización.
