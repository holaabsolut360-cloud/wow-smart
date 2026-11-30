# 09 — Compatibilidad con DigitalizaTuNegocio360

## Contratos encontrados en DTN

**VERIFICADO EN CÓDIGO (DTN).** `API_CONTRACTS.md` identifica siete rutas como propuestas/no verificadas: resolución, vínculo, estados de empresa y aprovisionamiento, estado de suscripción y webhook. Los tipos definen envelope, `1.0.0-draft`, correlation/idempotency, tenant y errores. Los validadores MOCK aplican RUC, rol, tenant, consentimiento, aprobación y exclusión de notas privadas.

**VERIFICADO EN CÓDIGO (WOW-SMART).** En el servidor WOW-SMART no están implementadas las rutas draft indicadas. La API real observada es Express con Supabase y contiene onboarding/panel y CRUD de operación. No se encontró una API pública server-to-server documentada para integración.

## Comparación de decisiones acordadas

- **DOCUMENTADO, NO VERIFICADO:** Identidad `shared_now` puede mapearse a mismo sujeto Auth si ambos usan el mismo proyecto/issuer; no se encontró evidencia de esa configuración. Aplicación DTN actualmente descrita con persistencia DEMO local y backend PHP futuro.
- **VERIFICADO EN CÓDIGO (WOW-SMART):** Onboarding crea empresa inmediatamente tras sesión Auth y fija trial de 15 días. **DOCUMENTADO, NO VERIFICADO (DTN):** regla de aprovisionamiento por aprobación exige oportunidad ganada o cotización aprobada, consentimiento y aprobación explícita de administración. Son flujos distintos; no conectar la ruta de onboarding sin guardia adicional.
- **DOCUMENTADO, NO VERIFICADO:** comercialización `combined` es decisión del contrato, pero el catálogo real WowSmart tiene tres productos y pago manual por transferencia/Yape/Plin con revisión SuperAdmin; no hay pasarela automatizada acreditada.
- **VERIFICADO EN CÓDIGO:** MOCK usa datos sintéticos, `localStorage` propio (`dtn360_wow_smart_mock_v1`), simula eventos, respuestas, idempotencia y error transitorio; ninguna red real. No prueba conducta de WOW-SMART.

## Resultado

**PENDIENTE DE VALIDACIÓN.** Compatibilidad conceptual parcial (empresa/propietario/plan), incompatibilidad operacional para endpoints, roles, RUC, suscripciones, webhook y tenant. Sin contrato real validado, no es posible aprobar una conexión real.

**PROPUESTA.** Mantener el adaptador MOCK como referencia de UX/contrato. Antes de implementación real, convertir cada ruta a contrato pactado con códigos/estados reales, fixtures de staging y revisión de seguridad. La etiqueta `1.0.0-draft` no constituye compatibilidad con una API existente.
