# 05 — Planes, suscripciones y módulos

## Estado WowSmart

- **VERIFICADO EN CÓDIGO.** La migración inicial guarda en `companies` `plan` y `subscription_status`/fecha de fin como texto/fecha; estados consumidos incluyen Activa, Prueba Gratuita, Pendiente, Suspendida y Vencida. Onboarding crea plan Emprendedor con prueba de 15 días. El backend puede bloquear suspendidas y poner vencidas en modo lectura según configuración.
- **VERIFICADO EN CÓDIGO.** El checkout presenta Emprendedor (S/15), Negocio Pequeño (S/39) y Empresa (S/79), agrega IGV y contempla descuento anual. La solicitud de pago se inserta como Pendiente y SuperAdmin aprueba/rechaza manualmente; al aprobar se actualiza plan/estado/fecha de empresa. Los precios viven duplicados en frontend y servidor.
- **VERIFICADO EN CÓDIGO.** Hay rutas `/api/superadmin/planes` que consultan/gestionan una tabla `plans`, además de precios/features estáticos en componentes. Las migraciones del repositorio no crean `plans` ni `subscription_payments`; existencia y correspondencia son **PENDIENTE DE VALIDACIÓN** en la base desplegada.
- **VERIFICADO EN CÓDIGO.** Algunas funciones se habilitan con comparaciones hardcodeadas de plan (p. ej., recetas solo para Empresa/“pro” y negocio gastronómico); el código no ofrece un catálogo canónico de módulos con códigos estables y API de entitlement uniforme.

## Comparación con contratos DTN

- **DOCUMENTADO, NO VERIFICADO.** Contrato propone lectura por `subscriptionId`, `planCode`, estados normalizados `prueba/activa/suspendida/cancelada/vencida`, renovación PEN y eventos de cambios. El mapping marca `subscription_id` como referencia conceptual, no confirma tabla WOW-SMART. Evidencia: [API draft](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/API_CONTRACTS.md`), [modelo conceptual](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/DATA_MAPPING.md`).
- **PENDIENTE DE VALIDACIÓN.** No hay ID de suscripción visible en esquema de migraciones revisado ni endpoint de lectura pública/servicio para suscripción en rutas enumeradas. `company_id` y pagos manuales no bastan para confirmar `subscriptionId`.

## Diferencias / propuesta

El plan comercial actual no equivale al `requestedPlanCode` propuesto por DTN (`WS-STARTER/PRO/EMPRESA`) ni las listas de módulos MOCK equivalen a permisos reales. **PROPUESTA:** definir un catálogo único de plan/módulos, códigos estables, límites y estados normalizados; exponerlo solo mediante interfaz autenticada y versionada. No activar planes ni suscripciones durante esta etapa.
