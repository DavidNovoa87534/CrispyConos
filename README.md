# Crispy Conos — instalación final

Aplicación estática para GitHub Pages y Supabase. No contiene backend Node, claves privadas, tokens Gmail ni credenciales bancarias.

## Archivos

- `public/index.html`: navegación, historial, notificaciones y voz.
- `public/arqueo.html`: arqueo original sin modificar.
- `public/supabase-config.js.example`: única configuración pública para todos los computadores.
- `supabase/functions/`: Edge Functions.
- `supabase/migrations/`: SQL en orden obligatorio.

## Secretos ya existentes: no crear ni cambiar

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `GMAIL_OAUTH_SETUP_KEY`
- Token de Vault `gmail_refresh_token`, guardado por `store_gmail_refresh_token`.

## Secretos/configuración nuevos estrictamente necesarios

1. Edge Function Secret `BANCOLOMBIA_ALLOWED_SENDERS`: correo oficial real visible en el campo **De** de Bancolombia. No se adivina.
2. Solo para sincronización aun con computadores apagados: Edge Function Secret `CRON_SYNC_SECRET`, valor aleatorio.
3. Para el Cron, cree en **Vault** los secretos `project_url` con `https://hbbehwkzzzofsagpweie.supabase.co` y `crispy_cron_sync_secret` con exactamente el mismo valor de `CRON_SYNC_SECRET`.

Los dos últimos no se usan si se prefiere sincronizar únicamente cuando la aplicación esté abierta.

## Instalación Supabase

1. En SQL Editor ejecute, en este orden, las tres migraciones base. Funcionan sin Cron:
   - `202612020001_consignaciones.sql`
   - `202612020002_bancolombia_exact_format.sql`
   - `202612020003_consignaciones_stats.sql`
   - Si las tres anteriores ya se ejecutaron, ejecute ahora `202612020005_edge_function_permissions.sql` para corregir privilegios mínimos de las Edge Functions.
2. Configure `BANCOLOMBIA_ALLOWED_SENDERS`. Las Functions usan los OAuth ya existentes `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
3. **Solo si desea Cron:** habilite primero `pg_cron` y `pg_net` en Database > Extensions. Después cree primero el Edge Function Secret `CRON_SYNC_SECRET` y los secretos Vault `project_url` y `crispy_cron_sync_secret` (mismo valor de `CRON_SYNC_SECRET`). Solo entonces ejecute `202612020004_schedule_gmail_sync.sql`.
4. Despliegue las Functions en el proyecto `hbbehwkzzzofsagpweie`:

```powershell
supabase link --project-ref hbbehwkzzzofsagpweie
supabase functions deploy consignaciones-sync
supabase functions deploy consignaciones-dashboard
```

5. Cree el usuario de operación en Supabase Auth e inscríbalo:

```sql
insert into public.crispy_operators(user_id) values ('UUID_DEL_USUARIO');
```

6. En Authentication configure la URL de GitHub Pages como Site URL y Redirect URL para el enlace de acceso.

## Publicar en GitHub Pages

1. Copie `public/supabase-config.js.example` como `public/supabase-config.js`.
2. Pegue únicamente la **Publishable key** de Settings > API > Project API keys. Es pública y no es la service role.
3. Suba todo el contenido de `public/` a la raíz del repositorio GitHub Pages.

La URL `https://hbbehwkzzzofsagpweie.supabase.co` está centralizada en ese archivo. Todos los computadores abren el mismo sitio y consultan la misma base de datos; no se guarda ninguna credencial privada en el navegador.

## Funcionamiento

La Function sincroniza Gmail con `gmail_refresh_token` usando `get_gmail_refresh_token`; ese token nunca llega al frontend. Acepta únicamente correos de remitentes autorizados que cumplan el formato de pago **recibido** para CRISPY CONOS. Guarda ID único Gmail, remitente, monto, cuenta, llave, fecha/hora y referencia solo si existe.

- Con la página abierta: cada computador consulta y actualiza cada 30 segundos; el botón **Sincronizar ahora** fuerza una revisión.
- Con Cron configurado: Supabase ejecuta la revisión cada cinco minutos aunque no haya computadores encendidos. Al abrir la página se ve el historial guardado.
- La voz, campana y aviso visual requieren que la página esté abierta. El navegador exige una interacción inicial: active **Voz activa** o pulse **Probar sonido** una vez por computador.

Los anuncios no incluyen el historial inicial, se recuerdan por dispositivo y se encolan para no interrumpirse. Dos computadores abiertos pueden recibir su propio aviso; el sistema evita repetirlo dentro del mismo computador, pero no puede silenciar físicamente otro navegador distinto sin un servicio de coordinación adicional.

## Seguridad

RLS está habilitado. Los usuarios anónimos no pueden consultar ni escribir consignaciones. Las Functions comprueban JWT y `crispy_operators`; la función de sincronización acepta además el secreto exclusivo de Cron. Service role, token Gmail y OAuth solo se usan dentro de Supabase.

## POS 80 mm

`arqueo.html` conserva la impresión convencional. La impresión POS sin diálogo depende de QZ Tray y de la configuración/certificado/firma de QZ en el computador; este proyecto no contiene claves privadas de firma ni declara esa impresión como probada.

## Pruebas posteriores a instalación

1. Enviar un correo real de notificación Bancolombia y pulsar **Sincronizar ahora**: debe aparecer una sola fila.
2. Pulsar de nuevo: la misma fila no debe duplicarse.
3. Aplicar búsqueda y rango de fechas: las filas cambian, los cuatro indicadores no.
4. Abrir desde dos computadores con usuarios autorizados: ambos deben ver las mismas filas.
5. Con voz activada, registrar una transferencia nueva: debe sonar campana y luego “Has recibido … pesos”.
6. Revisar Edge Function Logs y Cron Jobs tras cinco minutos para confirmar la ejecución programada.

No se ha ejecutado una conexión real a Gmail, una impresión POS ni una migración en producción desde este repositorio; esas pruebas requieren el acceso al proyecto Supabase e impresora.

## Corrección de permisos Edge Functions

`202612020005_edge_function_permissions.sql` otorga solamente a `service_role` los privilegios que usan las Functions: lectura de operadores, lectura/inserción de consignaciones, lectura/actualización de estado y ejecución de las dos RPC. No otorga acceso a `anon` ni permisos directos sobre Supabase Vault. Después de ejecutarla, vuelva a desplegar `consignaciones-dashboard` y `consignaciones-sync`.
