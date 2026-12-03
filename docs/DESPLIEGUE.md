# Checklist de despliegue y entrega

Fecha límite: **jueves 3 de diciembre de 2026, 6:00 p.m. (hora del centro de México)**.

Marca cada casilla al terminarla. Ninguna credencial de esta lista va en el repositorio: todas van **solo en el correo** de entrega.

## 1. Antes de subir el código

- [ ] `npm test`, `npm run typecheck` y `npm run build` sin errores.
- [ ] `git status` no muestra `.env.local` (está en `.gitignore`; solo se sube `.env.example`).
- [ ] Ningún secreto en el repositorio ni en el historial. Comprobado en la fase 9: los valores de `.env.local` no aparecen en `git grep`, ni en `git log -p`, ni en `.next/static` (el JavaScript que recibe el navegador).
- [ ] *(Opcional)* Agregar `.idea/` a `.gitignore`: hoy hay archivos del IDE en el repositorio. No tienen secretos, pero no son parte del proyecto.
- [ ] Historial de commits real, hecho por ti y por fases. El PDF pide "historial de commits real".
- [ ] Subir a GitHub: repositorio público, o privado con acceso para los evaluadores.

## 2. Proyecto en Vercel (plan Hobby)

- [ ] **Add New → Project** → importa el repositorio de GitHub.
  - **Project Name** define la dirección: `https://<nombre>.vercel.app`, si está libre. Ese es tu `APP_URL`.
  - Framework: Next.js (se detecta solo). **No cambies el Build Command**: lo define `vercel.json` (typecheck → pruebas → preparar la base → `next build`). Si lo sobrescribes en el panel, se dejan de correr las pruebas y las migraciones.
  - Si falla el typecheck o una prueba, el deploy se cancela antes de tocar la base y sigue en línea el anterior.
  - El primer deploy puede salir antes de tener base de datos: la app solo la usa al recibir peticiones.
- [ ] **Settings → General → Node.js Version: 24.x.** `package.json` pide Node ≥ 24.2 (`engines`).

## 3. Base de datos de producción: Neon desde Vercel

Una base **nueva y vacía**, creada desde Vercel con la integración de Neon. La de desarrollo no se usa en
producción: tiene datos de las pruebas.

- [ ] En el proyecto: **Storage → Create Database → Neon** (Marketplace). Acepta los términos y elige:
  - **Región:** `Washington, D.C., USA (East) – iad1`, la misma región donde Vercel corre las funciones por defecto. Una base lejos de las funciones hace lenta cada consulta.
  - **Plan:** Free.
- [ ] **Connect Project** a tu proyecto, al menos con el entorno **Production**.
  - Vercel agrega solo `DATABASE_URL`, que es la que usa el código, y otras como `DATABASE_URL_UNPOOLED`, `PGHOST` y `POSTGRES_URL`. Esas otras no se usan.
  - **No crees `DATABASE_URL` a mano antes de este paso**: si ya existe, la integración no puede agregarla.
  - Si te ofrece crear ramas de base para *Preview*, puedes dejarlo apagado: solo se evalúa producción.
- [ ] **Las tablas se crean solas en el siguiente deploy.** El build de Vercel (`vercel.json`), después de pasar el
  typecheck y las pruebas, ejecuta `src/db/preparar-despliegue.ts`: aplica las migraciones que falten y corre el seed. Después de conectar la base,
  haz **Deployments → … → Redeploy** y en el log del build busca:

  ```
  Preparar base (production): aplicando migraciones...
  Preparar base: corriendo el seed...
  Preparar base: administrador inicial → creado
  Preparar base: lista.
  ```

  El administrador inicial (`ADMIN_INICIAL_*`) también se crea en este paso si no existe, y su contraseña se le
  envía por correo. Otros resultados posibles: `ya_existe`, `sin_configurar` (no pusiste las variables) o
  `sin_correo` (falta Brevo). Si no se pudo crear, el deploy sigue y la app lo reintenta al arrancar.

  - Si dice "no hay DATABASE_URL en este entorno", la base no está conectada a ese entorno (o la variable tiene un prefijo).
  - Si una migración falla, el build falla y sigue en línea el deploy anterior.
  - Solo pasa dentro de Vercel: el script revisa `VERCEL=1`, así que en tu máquina no toca la base.
  - Si prefieres hacerlo a mano, copia la URL (**Storage → tu base → .env.local → Show secret**) y corre
    `DATABASE_URL="…" npm run db:migrate` y `DATABASE_URL="…" npm run db:seed`. Las dos formas usan la misma tabla de
    control (`drizzle.__drizzle_migrations`), así que nunca aplican una migración dos veces.

- [ ] **El administrador**, de una de dos formas:
  - **Automático (recomendado):** en el paso 4 agrega `ADMIN_INICIAL_EMAIL` y `ADMIN_INICIAL_NOMBRE`. En el siguiente deploy, justo después de crear las tablas, se crea si no existe y se le **envía la contraseña por correo** (si ahí no se pudo, lo reintenta la app al arrancar). Necesita Brevo configurado en Vercel. Si el correo no sale, no queda creado y se reintenta en el siguiente arranque; revisa **Logs** buscando "Admin inicial".
  - **Manual:**

    ```bash
    DATABASE_URL="postgresql://...-pooler...neon.tech/neondb?sslmode=require" APP_URL="https://<tu-app>.vercel.app" npm run db:crear-admin -- --email lefarrera@gmail.com --nombre "Luis Farrera"
    ```

    Si Brevo está configurado en `.env.local`, la contraseña temporal **llega a tu correo** con el enlace a `APP_URL` y no se imprime. Si no, el comando la imprime: guárdala, porque se muestra una sola vez.

  > Los scripts leen `.env.local` solo si la variable no viene ya en el entorno. Así, la URL de la línea de comandos tiene prioridad (`process.loadEnvFile` no pisa variables existentes) y no tocas tu base de desarrollo.

## 4. Variables y servicios del proyecto

- [ ] **Storage → Blob**: conecta tu almacén **público** al proyecto. Vercel agrega `BLOB_READ_WRITE_TOKEN` solo.
- [ ] **Settings → Environment Variables** (entorno *Production*):

  | Variable | Valor |
  |---|---|
  | `DATABASE_URL` | Ya la puso la integración de Neon (paso 3). No la edites |
  | `FAKEAPI_KEY` | Tu API key de fakeapi.dev |
  | `CRON_SECRET` | Uno **nuevo**, distinto del local: `openssl rand -hex 32` |
  | `BLOB_READ_WRITE_TOKEN` | Ya la puso el paso de Storage (revísala) |
  | `BREVO_API_KEY` | *(Opcional)* API key de Brevo, para mandar las contraseñas temporales por correo |
  | `CORREO_REMITENTE` | *(Opcional)* Un remitente **verificado** en Brevo |
  | `CORREO_REMITENTE_NOMBRE` | *(Opcional)* Por ejemplo "Programa de lealtad" |
  | `ADMIN_INICIAL_EMAIL` | *(Opcional)* `lefarrera@gmail.com`: administrador que se crea solo al arrancar (paso 3) |
  | `ADMIN_INICIAL_NOMBRE` | *(Opcional)* `Luis Farrera` |
  | `APP_URL` | La dirección de producción, por ejemplo `https://<tu-app>.vercel.app` (sin `/` al final). Es el enlace "Entrar" de los correos |

- [ ] **Deploy.** Si agregaste variables después del primer deploy, haz **Redeploy**: las variables solo se aplican a deploys nuevos.
- [ ] **Settings → Cron Jobs**: aparece `/api/cron/sync` con `0 12 * * *` (06:00 en México). En Hobby, Vercel puede ejecutarlo en cualquier momento dentro de esa hora. El cron solo corre en el deploy de **producción**.

## 5. Primer arranque en producción

Sustituye `https://<tu-app>.vercel.app` por tu URL.

- [ ] `/login` → entra con el administrador del paso 3 (con el automático, abre primero cualquier página para que la app arranque y revisa tu correo) → te obliga a cambiar la contraseña.
- [ ] **Sincronización → Sincronizar ahora**. Debe terminar en `success` en unos 20–30 s, con unos 76 requests, 1,000 clientes, 3,047 pedidos y 3,475 pagos.
- [ ] **Inicio**: Bronce 505 · Plata 427 · Oro 68.
- [ ] **En riesgo**: 279 (12 páginas). **Cumpleaños → pestaña "Al corte del PDF"**: 15. La pestaña "Próximo mes" depende de la fecha de hoy.
- [ ] **Recompensas → Importar productos de fakeapi.dev** (fase 12): 1,000 nuevos, inactivos. Activa los que quieras ofrecer.
- [ ] **Roles → Gerente**: agrégale el permiso "Enviar cupones de regalo" (en una base que ya existe, el seed solo se lo da al Administrador).
- [ ] Con un descuento activo, en **En riesgo** selecciona 2 o 3 clientes → **Enviar cupones**. Su fila debe decir "Enviado el …" y en Vercel *Logs* deben aparecer las líneas "Cupón de regalo". Si no ves el recuadro de envío, la pantalla te dice si a tu rol le falta el permiso.
- [ ] **Settings → Cron Jobs → Run** (botón de Vercel): crea otra corrida con origen `cron` y 0 cambios en puntos (idempotente).
- [ ] El cron rechaza a extraños. Debe responder **401**:

  ```bash
  curl -i https://<tu-app>.vercel.app/api/cron/sync
  ```

## 6. Datos para la entrega

> **Si configuraste Brevo:** al crear un usuario, la contraseña temporal se **envía a su correo** y ya no aparece en pantalla. Usa correos que sí recibas (por ejemplo `tu-correo+gerente@gmail.com`). Si el envío falla, la contraseña se muestra en pantalla como antes.

- [ ] **Un usuario de prueba por rol.** En **Usuarios → Nuevo usuario**, crea uno con rol *Administrador*, otro con *Gerente* y otro con *Atención a clientes*. Entra con cada uno (por ejemplo en una ventana privada) y cambia su contraseña temporal por la definitiva que vas a mandar. Así el evaluador no se topa con el cambio obligatorio.
- [ ] **Un cliente con portal ya activado.** Abre un cliente de nivel **Plata u Oro** (con puntos para canjear) → **Generar acceso** → entra en `/portal/login` con su correo y la temporal → crea la contraseña definitiva.
- [ ] **Catálogo.** Crea 3 o 4 recompensas con foto:
  - un producto con stock 1, para que puedan probar la "última unidad";
  - un descuento en porcentaje;
  - una recompensa de nivel Oro;
  - una con límite de 1 por cliente.
- [ ] **Token de evaluación.** En **Tokens de API → Generar token**, con nombre "Evaluación". Cópialo; se muestra una sola vez.
- [ ] Prueba el token:

  ```bash
  curl -i -H "Authorization: Bearer <token>" https://<tu-app>.vercel.app/api/fidelizacion/riesgo
  ```

  Debe responder 200 con una lista de 279 clientes y el header `access-control-allow-origin: *`.

  Sin el token debe responder **401**:

  ```bash
  curl -i https://<tu-app>.vercel.app/api/fidelizacion/riesgo
  ```

## 7. Revisión final de seguridad en producción

- [ ] Abre `/panel` con las DevTools del navegador (pestaña *Network*). Ninguna petición va a `fakeapi.dev`: solo el servidor habla con la fuente.
- [ ] En *Sources* (o con "View source"), busca el inicio de tu API key: no debe aparecer.
- [ ] Entra como **Atención a clientes**. No debe ver Usuarios, Roles, Tokens ni Sincronización, ni montos. Abrir `/panel/usuarios` a mano debe responder 403.
- [ ] Logs del deploy (Vercel → *Logs*): no aparecen la API key, tokens ni contraseñas.

## 8. Correo de entrega

Responde al correo de las instrucciones con:

```
URL en producción: https://<tu-app>.vercel.app
Repositorio:       https://github.com/<usuario>/<repo>

Panel (https://<tu-app>.vercel.app/login)
  Administrador:        <correo> / <contraseña>
  Gerente:              <correo> / <contraseña>
  Atención a clientes:  <correo> / <contraseña>

Portal del cliente (https://<tu-app>.vercel.app/portal/login)
  Cliente #<id>:        <correo> / <contraseña>

Token de evaluación (endpoints /api/fidelizacion/*):
  <token>
```

- [ ] Envíalo antes del **jueves 3 de diciembre, 6:00 p.m.**
- [ ] Después de enviarlo, no cambies las contraseñas ni revoques el token.
