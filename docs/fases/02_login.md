# Fase 2 · Login

## Qué se hizo

- **Login y logout** del equipo interno con correo y contraseña (hash con bcrypt).
- **Sesiones propias**: token aleatorio en una cookie `httpOnly`; en la base solo se guarda su SHA-256.
  Expiran a las 8 horas, y cerrar sesión las revoca en la base.
- **Bloqueo temporal** (punto extra): 5 intentos fallidos seguidos en 15 minutos bloquean ese correo
  15 minutos.
- **Guardas de permisos reutilizables** para páginas (`requerirPermiso`) y para rutas de la API
  (`conPermiso`), que responden **401** sin sesión y **403** sin permiso.
- **Cambio de contraseña**, obligatorio cuando el usuario tiene una contraseña temporal.
- **Script para crear el primer administrador** con contraseña temporal aleatoria.
- **Bitácora**: se registran `login`, `logout` y `cambiar_contrasena` en `audit_log`.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/auth/contrasenas.ts` | Hash y verificación con bcrypt, contraseña temporal aleatoria y reglas para contraseñas nuevas. |
| `src/modules/auth/tokens.ts` | Genera tokens de 32 bytes y calcula su SHA-256 (lo único que se guarda). |
| `src/modules/auth/sesiones.ts` | Crear, leer, cerrar y revocar sesiones. Maneja la cookie. |
| `src/modules/auth/bloqueo.ts` | Cuenta fallos seguidos y decide el bloqueo. La parte de cálculo es una función pura. |
| `src/modules/auth/login-interno.ts` | El flujo de login: revisar bloqueo → buscar usuario → comparar → registrar intento → crear sesión. |
| `src/modules/permisos/acceso.ts` | Función pura `evaluarAcceso(usuario, permiso)` → 200, 401 o 403. |
| `src/modules/permisos/usuario-actual.ts` | Lee la sesión y carga el usuario, su rol y sus permisos desde la base (una vez por petición). |
| `src/modules/permisos/guardas.ts` | `requerirUsuario`, `requerirPermiso` (páginas) y `conPermiso` (rutas de la API), más la revisión de `Origin`. |
| `src/lib/ip.ts` | Saca la IP del header `x-forwarded-for` (Vercel) y la valida. |
| `src/lib/auditoria.ts` | Escribe en `audit_log`. |
| `src/lib/env.ts` | Ajustado: ahora valida cada variable por separado (`leerVariable`), para que el login funcione sin el token de Vercel Blob. |
| `.claude/launch.json` | Configuración para levantar `npm run dev` desde el editor. |
| `src/app/api/auth/login/route.ts` | `POST /api/auth/login` → 200, 400, 401 o 429 (bloqueado). |
| `src/app/api/auth/logout/route.ts` | `POST /api/auth/logout` → revoca la sesión y borra la cookie. |
| `src/app/api/auth/cambiar-contrasena/route.ts` | `POST` con `{ actual, nueva }`. Al cambiarla, cierra las otras sesiones del usuario. |
| `src/app/login/*` | Página y formulario de login. |
| `src/app/panel/layout.tsx` | Marco del panel: sin sesión manda a `/login`. |
| `src/app/panel/page.tsx` | Inicio del panel: muestra el rol y los permisos del usuario. |
| `src/app/panel/cambiar-contrasena/*` | Página y formulario para cambiar la contraseña. |
| `src/app/forbidden.tsx` | Página 403 que muestra `forbidden()`. |
| `src/db/crear-admin.ts` | `npm run db:crear-admin -- --email ... --nombre "..."`. |
| `next.config.ts` | Activa `experimental.authInterrupts` para poder usar `forbidden()`. |

## Cómo funciona el login, paso a paso

1. El formulario manda `{ email, password }` a `POST /api/auth/login`.
2. Zod valida el cuerpo y pasa el correo a minúsculas.
3. Si ese correo está bloqueado → **429**, sin revisar la contraseña.
4. Se busca al usuario y se compara con bcrypt. Si el correo no existe, se compara contra un hash de
   relleno para que la respuesta tarde lo mismo.
5. Se guarda el intento en `login_attempts`. Si es el 5.º fallo seguido, ese intento guarda
   `blocked_until`.
6. Si falló → **401** con el mismo mensaje en todos los casos.
7. Si funcionó → se crea la sesión (cookie + fila en `sessions`) y se registra en `audit_log`. Si
   `must_change_password` está activo, el navegador va a `/panel/cambiar-contrasena`, y cualquier otra
   página o API responde 403 hasta que se cambie.

## Cómo usar las guardas en las fases siguientes

```ts
// En una página (server component):
const usuario = await requerirPermiso("ver_listas"); // 403 si no lo tiene

// En una ruta de la API (route.ts):
export const POST = conPermiso("gestionar_usuarios", async (req, ctx, usuario) => {
  // aquí ya se sabe que hay sesión y permiso
  return Response.json({ ok: true });
});
```

## Cómo probarlo

```bash
npm test
```

Con una base en Neon (`.env.local` con `DATABASE_URL`), en orden:

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

```bash
npm run db:crear-admin -- --email admin@ejemplo.com --nombre "Ana Admin"
```

```bash
npm run dev
```

Abre `http://localhost:3000`: te manda a `/login`. Entra con la contraseña temporal, cámbiala, y verás
tu rol y permisos. Para probar el bloqueo, falla 5 veces seguidas y el 6.º intento responde 429.

Probar una API sin sesión (debe responder 401):

```bash
curl -i -X POST http://localhost:3000/api/auth/cambiar-contrasena -H "Content-Type: application/json" -d '{"actual":"x","nueva":"y"}'
```

### Lo que ya se verificó

- **50 pruebas en verde**, `typecheck` y `build` sin errores.
- Pruebas de permisos: `evaluarAcceso` (401/403/200, cambio pendiente) y **la matriz completa** de los
  3 roles × 12 permisos. `conPermiso` con usuario simulado: 401 sin sesión, 403 sin permiso (y el
  handler no se ejecuta), 200 con permiso, 403 si el `Origin` es de otro sitio.
- Pruebas de contraseñas (bcrypt, temporales únicas, 11 casos de rechazo), tokens y bloqueo.
- **Flujo completo contra Neon** (con `npm run dev` y `curl`, y en el navegador):

  | Prueba | Resultado |
  |---|---|
  | `/panel` sin sesión | 307 → `/login` |
  | API sin sesión | 401 |
  | Contraseña incorrecta / correo inexistente | 401, mismo mensaje |
  | Cuerpo inválido | 400 |
  | Login con correo en MAYÚSCULAS | 200 (se normaliza) |
  | Cookie | `HttpOnly; SameSite=lax; Path=/`, vence en 8 h (en producción además `Secure`) |
  | Con contraseña temporal, `/panel` | 307 → `/panel/cambiar-contrasena` |
  | Nueva contraseña con el correo o el nombre | 400 con el motivo |
  | Cambio con `Origin` de otro sitio | 403 |
  | Cambio válido | 200; la otra sesión abierta queda revocada; la temporal deja de servir |
  | Logout | 200; esa cookie ya no sirve; otras sesiones siguen vivas |
  | Sesión con `expires_at` en el pasado | 307 → `/login` |
  | 5 fallos seguidos | el 5.º responde 429; la contraseña correcta también responde 429 mientras dure el bloqueo; otro correo no se afecta |
  | Base de datos | `sessions.id` es un hash de 64 caracteres; `password_hash` empieza con `$2b$12$`; `audit_log` registra login, logout, cambio de contraseña y creación de usuario |

- La página 403 (`forbidden()`) todavía no la usa ninguna pantalla: llegará con las pantallas de la
  fase 3. Las reglas 401/403 de las rutas sí están probadas.

## Conceptos que aparecen

- **bcrypt**: hash lento a propósito y con "sal" aleatoria. Dos usuarios con la misma contraseña tienen
  hashes distintos, y probar millones de contraseñas tarda demasiado.
- **Cookie httpOnly / secure / sameSite=lax**: JavaScript no puede leerla, solo viaja por HTTPS y el
  navegador no la manda en un POST que viene de otro sitio.
- **CSRF**: que otro sitio haga que tu navegador mande una petición con tu cookie. Se frena con
  `sameSite=lax` y revisando el header `Origin`.
- **401 vs 403**: 401 = "no sé quién eres" (falta sesión); 403 = "sé quién eres, pero no puedes".
- **Enumeración de usuarios**: deducir qué correos existen por el mensaje o el tiempo de respuesta. Se
  evita con un mensaje único y el hash de relleno.
- **`cache` de React**: guarda un resultado solo durante una petición; el layout y la página comparten
  la misma consulta del usuario.
- **Función pura**: no toca base ni red; mismo resultado con los mismos datos. Por eso
  `evaluarAcceso` y `calcularBloqueo` se prueban sin base de datos.
