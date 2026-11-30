# 02 — Usuarios, roles y permisos

## WOW-SMART

- **VERIFICADO EN CÓDIGO.** La identidad autenticada reside en Supabase Auth (`auth.users`); onboarding liga la empresa a `user.id` mediante `companies.user_id`. El esquema incluye `system_users` para nombres, correo y cuatro roles (`Administrador`, `Cajero`, `Vendedor`, `Supervisor`), pero no define FK a `auth.users`, UUID de identidad autenticada ni credenciales para esas filas. Evidencia: [esquema](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/supabase/migrations/20240101000000_initial_schema.sql`), [tipos](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/types.ts`).
- **VERIFICADO EN CÓDIGO.** El frontend aplica `hasAccess` según estado local `currentUserRole`; la vista ofrece “Simular Rol” y el valor inicial es Administrador. Esto no constituye autenticación/autorización de staff. Las rutas Express verifican sesión Supabase, mientras las políticas RLS de `system_users` se basan en que el usuario sea propietario de la empresa. No se encontró autorización backend por rol de cada empleado.
- **PENDIENTE DE VALIDACIÓN.** No se puede concluir que WOW-SMART admita login de cajeros/vendedores como identidades individuales solo por existir `system_users`. También falta verificar el esquema vivo y posibles migraciones/configuración fuera del repositorio.
- **DOCUMENTADO, NO VERIFICADO.** Digitaliza define `superadmin`, `administrador`, `coordinador_comercial`, `vendedor_campo`, `ejecutivo_comercial`, `especialista` y `cliente`; el contrato permite flujos de integración a administrador/superadmin. Evidencia: [arquitectura DTN](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/INTEGRATION_ARCHITECTURE.md`), [validadores MOCK](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/src/integrations/wowSmart/validators.ts`).

## Compatibilidad y acciones

La taxonomía de roles no coincide. El rol de Digitaliza no se debe mapear por nombre a un rol WowSmart ni aceptarse desde el payload. El contrato `actorRole` del MOCK es validación de dominio del adaptador cliente; no prueba enforcement en PHP, WOW-SMART ni una API remota.

**PROPUESTA.** La siguiente etapa debe definir identidad UUID única y una tabla/mecanismo de membresías de empresa con rol atribuible a usuario Auth; imponer cada permiso en backend y base de datos, no solo ocultar pestañas. Si integración se limita a lectura/escritura de empresa, usar una identidad de servicio con alcance mínimo y conservar aparte actor humano validado por BFF.

**Recomendación:** bloqueo para uso de permisos de staff o ejecución desde navegador; validar primero el modelo real de usuarios y autorización server-side.
