# 04 — RLS y seguridad

## Controles observados

- **VERIFICADO EN CÓDIGO.** La migración activa RLS en las tablas principales. SELECT/UPDATE de empresas se basan en `auth.uid() = user_id`; tablas operativas filtran por propietario vía `companies.user_id`. La migración de hardening reemplaza políticas de `profiles` si la tabla existe y añade `WITH CHECK` explícito para suppliers, purchase_orders y batches. Evidencia: [esquema inicial](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/supabase/migrations/20240101000000_initial_schema.sql`), [hardening](`https://github.com/holaabsolut360-cloud/wow-smart/blob/df31cd09697b6536cdc553b17d79e15581047e58/supabase/migrations/20260717000000_production_hardening.sql`).
- **VERIFICADO EN CÓDIGO.** El Express verifica Bearer con Supabase Auth. En producción el código exige URL/anon key y SuperAdmin config; el README también declara service role en servidor. El cliente web usa anon key. No se inspeccionaron valores de entorno.
- **VERIFICADO EN CÓDIGO — RIESGO ALTO.** `companies` tiene política `SELECT USING (true)` para catálogo, y `products` política `SELECT USING (true)`. RLS filtra filas, no elimina por sí solo columnas sensibles. El esquema inicial incluye datos de pago/analytics de empresa y costo de compra/margen de producto; si permisos PostgREST permiten esas columnas, la política pública puede exponerlos. Revisar grants/vistas; no se consultó la instancia.
- **VERIFICADO EN CÓDIGO — RIESGO ALTO.** `orders` permite INSERT público con `WITH CHECK (true)`. Es una puerta de escritura amplia; no se ve allí validación de que `company_id` derive de una tienda/slug válida ni límites de campos. La ruta pública de Express valida algunos datos, pero cualquier acceso directo a PostgREST depende de esta política.
- **VERIFICADO EN CÓDIGO.** Varias políticas iniciales `FOR ALL` usan `USING` sin escribir `WITH CHECK` explícito. La política de sistema usuarios es por propietario, no por rol de empleado.
- **PENDIENTE DE VALIDACIÓN.** El esquema efectivo, grants por rol, vistas, funciones SECURITY DEFINER, RLS de tablas auxiliares y uso de service role solo se pueden establecer en staging mediante revisión autorizada. El repositorio no es prueba de migraciones aplicadas.

## Medidas previas a una integración real

**PROPUESTA.** Cerrar exposición de columnas con vistas públicas allowlist y permisos de columna/tablas; endurecer la inserción pública de pedidos mediante función/endpoint que valide empresa, producto, precio y campos permitidos; revisar IDOR y tenant de cada ruta. Probar matrices anon/authenticated/service_role en staging y verificar con pruebas de aislamiento aprobadas.

No se ejecutaron SQL, se consultó producción ni se modificaron políticas.
