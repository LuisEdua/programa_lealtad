# Fase 11 · Correos con Brevo

## Qué se hizo

- Un **enviador de correos** con Brevo (`src/modules/correo`).
- **Comando `npm run db:crear-admin`:** también envía el correo. Si sale, la contraseña no se imprime en la terminal.
- **Enlace "Entrar" de los correos:** sale de la variable `APP_URL` (`src/modules/correo/url-app.ts`), en las rutas y
  en el comando. Sin ella, o con un valor que no sea `https://dominio`, se usa `http://localhost:3000`.
- **Usuarios del panel:** al crearlos y al restablecer su contraseña ("Restablecer contraseña"), la contraseña temporal se envía a su correo.
- **Acceso al portal de un cliente** (generar o restablecer): quien lo genera marca o no la casilla
  "Enviar la contraseña por correo a …". Viene desmarcada.
- **Un solo camino para la contraseña:**

  | Situación | Qué pasa |
  |---|---|
  | El correo salió | La respuesta **no** trae la contraseña. La pantalla dice "se envió a …". |
  | No se pidió correo | La contraseña se muestra en pantalla una vez, como antes. |
  | Brevo falló o no está configurado | La contraseña se muestra en pantalla una vez, con un aviso y el motivo. |

- Brevo es **opcional**. Sin sus variables, todo funciona como antes y las pantallas lo dicen.

## Administrador inicial automático

Con `ADMIN_INICIAL_EMAIL` y `ADMIN_INICIAL_NOMBRE`, la app revisa si ese usuario existe en dos momentos:

1. **En cada deploy de Vercel**, justo después de migrar y sembrar (`src/db/preparar-despliegue.ts`).
2. **Al arrancar cada instancia del servidor** (`src/instrumentation.ts` → `register()`), por si el deploy no pudo.

Si no existe, lo crea como Administrador y le envía su contraseña temporal por correo. El módulo recibe la conexión
como parámetro y usa imports relativos con `.ts`, para que lo pueda ejecutar Node directo desde el script del deploy.

**En local** el paso del deploy no corre (el script solo actúa en Vercel), así que el administrador se crea al
arrancar `npm run dev`, siempre que `.env.local` tenga `ADMIN_INICIAL_*` y la base ya tenga tablas y roles.

| Situación | Qué pasa |
|---|---|
| Sin las variables | Nada: ni siquiera se toca la base. |
| El usuario ya existe | Nada: no cambia su contraseña ni envía correo. |
| Falta Brevo | No lo crea y avisa en el log: no habría cómo entregar la contraseña. |
| Falta el rol Administrador (no se corrió el seed) | No lo crea y avisa en el log. |
| Se crea y el correo sale | Queda en la bitácora (`crear_usuario` y `correo_enviado`). |
| Se crea y el correo falla | Se borra el usuario recién creado y se reintenta en el siguiente arranque. |
| Dos instancias arrancan a la vez | El `UNIQUE` del correo deja insertar solo a una, así que solo sale un correo. |

La contraseña **nunca se imprime**: al arrancar no hay pantalla, y en los logs de Vercel la vería cualquiera
con acceso al proyecto. Un error aquí (por ejemplo, la base caída) se registra pero no impide que la app arranque.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/correo/brevo.ts` | `enviarCorreo`: `POST https://api.brevo.com/v3/smtp/email` con el header `api-key`. Espera máxima de 10 s. Nunca lanza; los logs solo llevan el código de error de Brevo. |
| `src/modules/correo/plantillas.ts` | Los tres correos (usuario nuevo, contraseña restablecida y acceso al portal), en HTML y texto. `escaparHtml` evita que un nombre con `<etiquetas>` se inyecte. |
| `src/modules/correo/entregar.ts` | `entregarContrasena`: decide si la contraseña vuelve en la respuesta. |
| `src/app/api/panel/usuarios/route.ts` | Crea el usuario, manda el correo y registra en la bitácora `correo_enviado` o `correo_no_enviado` (con el motivo, nunca la contraseña). |
| `src/app/api/panel/usuarios/[id]/restablecer/route.ts` | Lo mismo al restablecer: correo "Tu nueva contraseña del panel". |
| `src/app/api/panel/clientes/[id]/acceso/route.ts` | Acepta `{ enviarCorreo?: boolean }`. Un cuerpo inválido → 400 antes de generar nada. |
| `src/db/crear-admin.ts` | Envía el correo con `enviarCorreo` y la misma plantilla de usuario nuevo; solo imprime la contraseña si el correo no salió. Registra `correo_enviado` / `correo_no_enviado` en la bitácora. |
| `src/modules/permisos/admin-inicial.ts`, `src/instrumentation.ts` | Administrador inicial automático (ver arriba). |
| `src/modules/portal/acceso.ts` | Ahora también devuelve el correo y el nombre del cliente. |
| `src/app/panel/usuarios/gestion.tsx`, `src/app/panel/clientes/[id]/acceso-portal.tsx` | Mensajes de "se envió" / aviso, y la casilla del portal. |

## Formato de las respuestas

```
POST /api/panel/usuarios/{id}/restablecer  → { correoEnviado: true } o { correoEnviado: false, contrasenaTemporal, motivoCorreo? }
POST /api/panel/usuarios                   → 201 { id, correoEnviado: true }
                                           → 201 { id, correoEnviado: false, contrasenaTemporal, motivoCorreo? }
POST /api/panel/clientes/{id}/acceso
  { "enviarCorreo": true }                 → { correoEnviado: true }
  { } o { "enviarCorreo": false }          → { correoEnviado: false, contrasenaTemporal }
```

## Cómo configurarlo

1. Crea una cuenta gratuita en https://app.brevo.com.
2. **Senders, domains & dedicated IPs → Senders**: agrega y verifica el correo remitente.
3. **SMTP & API → API keys**: genera una key.
4. En `.env.local` (y en Vercel):

   ```
   BREVO_API_KEY=xkeysib-...
   CORREO_REMITENTE=tu-remitente-verificado@...
   CORREO_REMITENTE_NOMBRE=Programa de lealtad
   APP_URL=http://localhost:3000
   ```

5. Reinicia `npm run dev` (las variables se leen al arrancar).

## Cómo probarlo

```bash
npm test
```

Con Brevo configurado y `npm run dev`:

1. **Usuarios → Nuevo usuario** con un correo tuyo (por ejemplo `tu-correo+gerente@gmail.com`). Debe decir
   "La contraseña temporal se envió a …" y llegarte el correo con el botón **Entrar**.
2. **Usuarios → Restablecer contraseña** en ese mismo usuario: llega un correo "Tu nueva contraseña del panel" y la anterior deja de servir.
3. **Clientes → un cliente → Acceso al portal**: marca la casilla y genera el acceso. Sin marcarla, la
   contraseña aparece en pantalla.

> Los correos de los clientes vienen de fakeapi.dev y son de prueba: un correo a ellos probablemente rebote.
> Para probar el portal sin rebotes, deja la casilla desmarcada.

### Lo que ya se verificó

- **359 pruebas en verde** (3 de `errorParaLog`; 8 del administrador inicial: crear, ya existe, sin variables, sin Brevo, sin rol, correo fallido que se deshace sin imprimir la contraseña, y dos instancias a la vez) (con `APP_URL`: diagonal final, puerto, sin valor y 4 valores inválidos), `typecheck` y `build` sin errores. Nuevas:
  - Brevo con `fetch` simulado: el formato exacto de la petición y la key en el header; sin configuración
    no llama; un error 401 devuelve el motivo y el log no contiene ni la key ni el contenido; sin conexión
    o por tiempo no lanza.
  - Plantillas: contraseña y enlace en HTML y texto, y un nombre con HTML se escapa.
  - Un solo camino: si el correo salió, la respuesta no contiene la contraseña.
  - Ruta del acceso al portal: tres cuerpos inválidos → 400.
- **Contra el servidor local, sin Brevo configurado:**
  - crear un usuario responde 201 con la contraseña y el motivo "no está configurado";
  - la bitácora registra `correo_no_enviado` sin la contraseña;
  - las pantallas muestran el aviso.
- **Arranque real** con `next start`: con Brevo desactivado, la app avisa "falta configurar Brevo" y no crea nada; con un usuario que ya existe, no hace nada ni envía correo.
- **Falta:** un envío real. Necesita tu API key y un remitente verificado en Brevo.

## Base de producción lista en cada deploy

- El build de Vercel está escrito en `vercel.json` (`buildCommand`), así queda en el repositorio y no en el panel:

  ```
  npm run typecheck && npm test && node src/db/preparar-despliegue.ts && npm run build
  ```

  Cada `&&` solo sigue si el paso anterior terminó bien. Si falla el typecheck o **una sola prueba**, el deploy se
  cancela **antes de tocar la base**. Las pruebas no necesitan variables de entorno (comprobado sin ninguna: 359 pasan).
- `preparar-despliegue.ts` solo actúa en Vercel (`VERCEL=1`): aplica migraciones pendientes, corre el seed y crea el
  administrador inicial. Sin `DATABASE_URL` se omite; si una migración falla, el deploy se cancela.
- `npm run build` sigue siendo solo `next build`. Se usa `npm run build` y no `next build` a secas porque fuera de
  los scripts de npm `next` no está en el PATH (`sh: next: command not found`).
- Probado el comando completo sin variables de entorno: termina bien; con una prueba que falla a propósito, termina
  con error y no llega ni a preparar la base ni a compilar.
- Probado contra una base vacía de Neon con `VERCEL=1`: primer deploy (16 tablas, 4 migraciones, 3 roles), segundo
  deploy sin cambios, Preview sin base (se omite), y `drizzle-kit migrate` después no vuelve a aplicar nada.
- **Fuga corregida en logs:** al probar una conexión fallida, Node imprimía el error completo con la URL de la base y
  su contraseña. Ahora todo pool se crea con `crearPool` (`src/db/pool.ts`), que atiende los errores de conexión, y los
  errores se registran con `errorParaLog` (`src/lib/error-seguro.ts`), también en las respuestas 500 y la
  sincronización. Comprobado: seed, crear-admin y preparar-despliegue con una contraseña falsa terminan con error
  y la contraseña no aparece en la salida.

## Conceptos que aparecen

- **Correo transaccional**: un correo que dispara una acción (crear cuenta, restablecer contraseña), no
  una campaña de marketing.
- **Remitente verificado**: Brevo solo envía desde correos o dominios que demostraste que son tuyos. Así
  evita que alguien mande correos haciéndose pasar por otro.
- **Escapar HTML**: convertir `<` en `&lt;` y similares para que un texto se vea tal cual y no se
  interprete como código.
- **`AbortSignal.timeout`**: corta la petición si el servicio no responde, para que la pantalla no se
  quede esperando para siempre.
