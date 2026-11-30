# 01 — Autenticación

**Auditoría de código:** WOW-SMART, snapshot `df31cd09697b6536cdc553b17d79e15581047e58` (rama por defecto observada el 2026-11-30).  
**Contratos comparados:** DigitalizaTuNegocio360, snapshot `de77eb606f47c62233f21629a100416cd8706591`, `1.0.0-draft`.  
**Alcance:** lectura de repositorios públicos; no se consultó una instancia Supabase ni se usaron credenciales privadas.

## Hallazgos

- **VERIFICADO EN CÓDIGO.** WOW-SMART usa `@supabase/supabase-js` en cliente y servidor. El cliente llama a `signInWithPassword`, `signUp`, recuperación y actualización de contraseña. El frontend requiere `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en producción. Evidencia: [cliente Supabase](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/lib/supabase.ts`), [autenticación](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/src/pages/Auth.tsx`).
- **VERIFICADO EN CÓDIGO.** El middleware Express obtiene el Bearer del encabezado y valida al usuario con `supabase.auth.getUser(token)`; los errores o la ausencia de usuario producen 401. El backend crea un cliente Supabase por petición que propaga el encabezado Authorization, de modo que las consultas usan el contexto JWT/RLS. Evidencia: [servidor y middleware](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/server.ts`).
- **VERIFICADO EN CÓDIGO.** La sesión SuperAdmin es distinta a Supabase Auth: cookie propia, token aleatorio de 32 bytes, hash SHA-256 almacenado y expiración de 8 horas; hay limitación de intentos para login. Se admiten cuentas en `superadmin_users` o cuenta maestra configurada en entorno. No confundir esta identidad privilegiada con un usuario de negocio.
- **DOCUMENTADO, NO VERIFICADO.** Digitaliza define autorización futura desde sesión de servidor/BFF y excluye secretos de su navegador. Su capa WOW-SMART actual usa `MockWowSmartAdapter`, no inicia conexiones ni contiene una credencial server-to-server. Evidencia: [arquitectura](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/INTEGRATION_ARCHITECTURE.md`), [requisitos de seguridad](`https://github.com/holaabsolut360-cloud/DIGITALIZA-TU-NEGOCIO/blob/de77eb606f47c62233f21629a100416cd8706591/docs/SECURITY_REQUIREMENTS.md`).

## Identidad compartida `shared_now`

**PENDIENTE DE VALIDACIÓN.** La identidad compartida es técnicamente viable si ambos productos autentican contra el mismo proyecto Supabase Auth y acuerdan mismo sujeto UUID, dominio/redirects, ciclo de sesión y recuperación. WOW-SMART no contiene un protocolo de confianza entre aplicaciones ni configuración comprobable del proyecto desplegado. Digitaliza documenta un backend PHP/MySQL futuro, no un proveedor Supabase productivo verificado.

**PROPUESTA.** Antes de integración real, decidir expresamente si `shared_now` significa mismo usuario Supabase o una cuenta federada; verificar en staging que el JWT destinado al BFF sea validado con issuer/audience correctos y que un JWT de navegador nunca sustituya la autorización server-to-server. No compartir `service_role`.

**Conclusión:** SSO no está demostrado. Compatibilidad condicional; no habilitar conexión real hasta validar la configuración de identidad y límites de confianza.
