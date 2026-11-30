# 10 — Recomendación final

## Dictamen

**RECHAZO TÉCNICO TEMPORAL para iniciar la integración real en el estado auditado.** La preparación DEMO puede permanecer aprobada. El rechazo aplica a conectar sistemas o ejecutar provisión ahora: el servidor WOW-SMART no implementa los siete endpoints draft, no expone contrato service-to-service verificado y faltan validaciones de identidad, roles, RUC, suscripción, eventos y superficie pública RLS. No se ejecutó ni autorizó ninguna acción de integración.

## Hallazgos críticos

1. **VERIFICADO EN CÓDIGO — Alto:** SELECT público sin filtro de filas sobre `companies` y `products`; revisar columnas/grants. Posible exposición de datos empresariales/costos.
2. **VERIFICADO EN CÓDIGO — Alto:** inserción pública de pedidos con `WITH CHECK (true)`; validar alcance e integridad del pedido.
3. **VERIFICADO EN CÓDIGO — Alto:** roles de `system_users` no se vinculan a Auth ni se imponen en backend; roles del dashboard son simulables en UI.
4. **VERIFICADO EN CÓDIGO — Alto:** auditoría operacional solo se agrega al array MOCK en `addAuditLog`; dashboard lee tabla `audit_logs`, pero no se encontró inserción persistente equivalente para esas acciones. SuperAdmin tiene log separado.
5. **PENDIENTE DE VALIDACIÓN — Alto:** tablas/objetos referidos por servidor (p. ej. `subscription_payments`, `platform_settings`, `superadmin_sessions/users`, `catalog_events`) no están todas creadas por las migraciones incluidas; requieren inventario de staging autorizado.
6. **VERIFICADO EN CÓDIGO — Bloqueante:** onboarding crea empresa y trial tras autenticación; no implementa la compuerta comercial/legal DTN como API de integración.
7. **PENDIENTE DE VALIDACIÓN — Bloqueante:** `shared_now` requiere mismo proveedor/sujeto o federación; ninguna configuración conjunta se verificó.
8. **VERIFICADO EN CÓDIGO:** no se encontró webhook de sincronización de empresa/suscripción ni recepción HMAC en rutas WOW-SMART; el MOCK sí los simula.

## Plan recomendado para la siguiente etapa (sin implementación ahora)

1. **Gobernanza:** aprobar alcance, propietario de datos y significado técnico de `shared_now`; mantener aprobación comercial `approval` y modelo `combined` como requisitos, no como cambios ya aplicados.
2. **Revisión segura de staging:** con autorización separada, inspeccionar esquema/grants/RLS, versión deployada, tablas auxiliares, configuración Auth y rutas; nunca usar credenciales privadas de producción en esta auditoría.
3. **Diseño de contrato:** confirmar campos reales de RUC, UUID, plan/suscripción, estado de empresa y roles; decidir webhook firmado vs polling y su dedupe/outbox.
4. **Controles previos:** corregir/publicar vistas públicas allowlist, proteger pedidos y persistir auditoría; enforcement backend de membresías/roles. Revisar pruebas de aislamiento.
5. **Implementación futura:** BFF server-to-server sin secretos frontend, tenant derivado de sesión, allowlist de DTO, correlación/idempotencia, logs sin PII, solicitudes auditables y entorno staging aislado.
6. **Validación de salida:** contract tests y pruebas de seguridad multi-tenant; aprobación técnica y expresa antes de cualquier despliegue.

## Alcance y limitación

Auditoría estática del snapshot público de ambos repositorios. No se ejecutaron tests, SQL ni llamadas a APIs desplegadas; no se inspeccionó producción, configuración privada, valores de entorno, datos vivos o cambios no publicados. Las recomendaciones de mitigación son **PROPUESTA**, no afirmaciones de incidentes explotados.
