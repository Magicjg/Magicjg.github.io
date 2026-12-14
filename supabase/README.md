# Backend del Radar de precios

Este backend conecta la página estática de GitHub Pages con Mercado Libre. Supabase guarda los productos y el historial, mientras que las Edge Functions consultan Mercado Libre sin exponer claves privadas en el navegador.

## Requisitos

- Un proyecto de Supabase.
- Una aplicación creada en [Mercado Libre Developers](https://developers.mercadolibre.com.mx/).
- Supabase CLI para aplicar la migración y publicar las Edge Functions.

## Preparación

1. Instala/usa Supabase CLI y ejecuta `supabase link --project-ref TU_PROJECT_REF` desde la carpeta `Magicjg.github.io`.
2. Aplica la migración con `supabase db push --remote`.
3. En Mercado Libre Developers, crea una aplicación con redirect URI exactamente igual a:
   `https://TU_PROJECT_REF.supabase.co/functions/v1/mercadolibre-oauth`
4. Configura los secretos de las Edge Functions (no los agregues a Git):

   - `APP_URL`: URL publicada del sitio, por ejemplo `https://magicjg.github.io`.
   - `MELI_REDIRECT_URI`: el redirect URI exacto configurado en la app de Mercado Libre.
   - `MELI_CLIENT_ID`: ID de la aplicación de Mercado Libre.
   - `MELI_CLIENT_SECRET`: secreto privado de la aplicación.
   - `CRON_SECRET`: cadena aleatoria larga para autorizar el proceso programado.

   `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` los proporciona Supabase. La service-role key solo debe usarse en las funciones del servidor.

   Puedes cargarlos desde el panel de Supabase en **Edge Functions → Secrets** o con Supabase CLI. No compartas `MELI_CLIENT_SECRET`, `CRON_SECRET` ni `SUPABASE_SERVICE_ROLE_KEY` en el chat ni en archivos públicos.

5. Publica las funciones:
   `supabase functions deploy mercadolibre-oauth --no-verify-jwt`
   `supabase functions deploy add-mercadolibre-product`
   `supabase functions deploy mercadolibre-status`
   `supabase functions deploy refresh-price`
   `supabase functions deploy refresh-prices --no-verify-jwt`
6. En Supabase Auth, agrega `https://magicjg.github.io/radar.html` a los redirect URLs y activa el método de acceso por email/contraseña. Mantén la confirmación de correo y configura SMTP para permitir registros externos.
7. Copia la URL del proyecto y la anon/publishable key a `supabase-config.js`. Esa clave pública está protegida por RLS; nunca copies aquí la service-role key ni el secreto de Mercado Libre.
8. Para consultar cada 12 horas crea dos entradas en Supabase Vault. Guarda la URL del proyecto en `radar_url` y el mismo valor de `CRON_SECRET` en `radar_cron_secret`. Ejecuta [schedule.sql](./schedule.sql) en SQL Editor. Comprueba el trabajo en Cron y la respuesta HTTP en `net._http_response`. Revisa también el campo `failed` del JSON aunque el estado sea 200.

## Prueba antes de publicar

- Sirve el sitio en un origen local, por ejemplo `http://localhost:8080`. Usa ese origen en `APP_URL` y agrega la URL local de radar.html en Auth. El callback de Mercado Libre sigue siendo la URL HTTPS de la función. Activa PKCE S256 en la app y habilita lectura y renovación. Al publicar, actualiza el origen.
- Ejecuta `node --test supabase/radar.test.mjs` con Node 24 para verificar enlaces y respuestas simuladas.
- Inicia sesión, conecta Mercado Libre y prueba el [MX Master 4](https://www.mercadolibre.com.mx/mouse-inalambrico-logitech-mx-master-4-grafite/p/MLM80697264#wid=MLM4384391126). Comprueba que external_id sea MLM4384391126. El catálogo MLM80697264 agrupa ofertas. Conserva el fragmento con wid al copiar el enlace.
- Se comprueba la publicación activa con GET /items/{id} y se usa amount de [sale_price](https://developers.mercadolibre.com.mx/productos-recibe-notificaciones/api-de-precios) con context=channel_marketplace. El acceso a publicaciones ajenas debe verificarse con la cuenta autorizada. Un 403 en cualquiera de los dos recursos impide registrar el precio. No se incluyen envío ni cupones personales.
- Repite la consulta tras 30 segundos. Si el precio es igual, solo cambia la hora de consulta. Un cambio de precio o moneda crea un registro mediante el trigger de la tercera migración. La tarjeta muestra la primera fecha de cada extremo en la moneda actual.
- Los endpoints de usuario validan el token con auth.getUser en las funciones. Despliega desde este directorio de proyecto para aplicar supabase/config.toml. El cron usa su propio secreto.

## Flujo actual preparado

- El usuario crea una cuenta/inicia sesión en Supabase.
- Conecta Mercado Libre mediante OAuth; el access token y refresh token quedan en la base de datos sin políticas de lectura para el navegador.
- La página pega un enlace de Mercado Libre México. El backend extrae el ID y consulta el precio actual.
- El primer precio queda guardado como punto inicial; el historial no puede reconstruirse antes de esa fecha si la tienda no lo ofrece.
- El job Cron actualiza periódicamente los productos activos.

La integración parte con artículos de Mercado Libre México (ID `MLM`). Los enlaces cortos y los artículos de otros países quedan fuera de esta primera versión.

El Cron pagina los registros y el servicio inicial está orientado a una lista personal de hasta 100 productos por cuenta. El OAuth solicita `offline_access` y solo lectura (`read`) para renovar tokens sin habilitar operaciones de escritura; el flujo usa `state` y PKCE S256.

## Control de acceso

La demo es pública. El correo confirmado habilita una solicitud pendiente. Solo el superadministrador puede aprobar, rechazar, suspender o reactivar cuentas. Cada usuario ve únicamente sus propios productos. La suspensión conserva el historial y excluye al usuario de las próximas consultas programadas.

El propietario se reserva en radar_private.owner con la huella SHA-256 del correo en minúsculas, fuera del código. La primera confirmación coincidente vincula el UUID. No se usa el orden de registro para asignar privilegios. No incluyas datos del propietario en migraciones. Para una instalación nueva configura la reserva antes de registrar al propietario.

El sitio de producción acepta el retorno de autenticación en radar.html por HTTPS. Las sesiones se guardan en la pestaña. Usa un proyecto separado para pruebas locales. Si cambias de proyecto, actualiza también connect-src en radar.html. Prueba los permisos en una base efímera con Node 24 y @electric-sql/pglite mediante `node --test supabase/approval.test.cjs supabase/radar.test.mjs`.

## Acceso con Google

En Google Auth Platform crea un cliente OAuth de aplicación web para público externo. Usa como origen JavaScript `https://magicjg.github.io` y como URI de redireccionamiento `https://TU_PROJECT_REF.supabase.co/auth/v1/callback`. Para una prueba, agrega las cuentas de prueba desde la sección Público si Google lo requiere. Usa únicamente los permisos de identidad básicos (openid, email y perfil).

En Supabase, Authentication → Sign In / Providers → Google, habilita el proveedor y guarda el ID y el secreto del cliente web. Conserva la validación de nonce. Las credenciales no se guardan en este repositorio. El retorno de Supabase está en radar.html. La URI de Mercado Libre es independiente.

El botón se muestra al cargar la página solo cuando Supabase indica que Google está activo. PKCE usa almacenamiento de sesión de la pestaña. Una cuenta nueva verificada queda pendiente de aprobación. Comprueba con una cuenta de prueba que solo vea la demo hasta su aprobación y que el administrador conserve el acceso con contraseña.

## Avisos de bajadas

Cada dispositivo requiere activación explícita desde una cuenta aprobada. En iPhone o iPad abre la app desde la pantalla de inicio. Al cerrar sesión con el botón de Radar se intenta desactivar la suscripción del dispositivo. Para equipos compartidos, desactiva los avisos antes de salir. Los avisos pueden mostrar precios y títulos en la pantalla bloqueada.

En un proyecto nuevo genera una única pareja de claves VAPID P-256 y guarda las claves en base64url como RADAR_VAPID_PUBLIC y RADAR_VAPID_PRIVATE en los secretos de Edge Functions. Conserva esas claves entre despliegues. Cambiarlas obliga a volver a suscribirse. APP_URL debe ser una URL HTTPS pública. Aplica las migraciones, despliega radar-push y ejecuta schedule-push.sql después de configurar los secretos de Vault indicados en schedule.sql.

Al bajar el precio de una publicación activa en la misma moneda se crea un aviso por dispositivo. Si se cruza el objetivo, cambia el título del mismo aviso. La consulta automática sigue cada 12 horas. La cola se revisa cada minuto y solo se invoca la función si hay trabajo. Se procesan hasta 24 entregas por lote, con cuatro intentos como máximo. La entrega depende del navegador y del sistema. El botón de prueba envía un aviso sin alterar el historial y permite una prueba por minuto.

Pruebas locales con Node y PGlite en approval.test.cjs y con Deno mediante `deno test --allow-env --no-lock supabase/push.test.ts`. Ninguna envía notificaciones reales.
