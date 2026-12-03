# Programa de lealtad

Programa de lealtad para una tienda en línea. Los clientes acumulan puntos por sus compras y suben de nivel. Canjean los puntos por productos o descuentos en un portal propio. El equipo interno da seguimiento desde un panel con roles y permisos.

Los datos vienen de [fakeapi.dev](https://fakeapi.dev). Una sincronización diaria los guarda en nuestra propia base y recalcula los puntos al **corte del 2026-04-30**.

- **Producción:** `https://<tu-proyecto>.vercel.app` (ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md))
- **Enunciado:** [docs/referencia/Prueba_tecnica_programa_lealtadDIC.pdf](docs/referencia/Prueba_tecnica_programa_lealtadDIC.pdf)

| Parte | Qué hace |
|---|---|
| Panel interno `/panel` | Resumen por nivel y top 10 por puntos. Lista de clientes paginada con búsqueda, ficha del cliente, listas paginadas de riesgo y cumpleaños (de hoy a un mes, o la ventana del PDF), exportación CSV. Catálogo de recompensas, canjes y cupones. Usuarios, roles, tokens de API y sincronización. Cada pantalla y cada acción exige su permiso. |
| Portal del cliente `/portal` | Muestra puntos disponibles, nivel y cuánto falta para el siguiente, historial, catálogo con el motivo si no puede canjear, sus canjes y sus cupones. |
| Endpoints de validación `/api/fidelizacion/*` | Formato exacto de la sección 6, con token Bearer y CORS. |
| Sincronización | Vercel Cron diario, más un botón manual con permiso. Pagina, maneja el 429, es idempotente y deja registrada cada corrida. |

## Stack

| Pieza | Elección | Plan |
|---|---|---|
| Framework | Next.js 16 (App Router) + TypeScript, React 19 | Vercel Hobby |
| Base de datos | Postgres en **Neon**, con Drizzle ORM y migraciones | Neon Free |
| Fotos | **Vercel Blob** (almacén público) | Vercel Hobby |
| Validación | Zod | — |
| Contraseñas | bcryptjs (costo 12) | — |
| Sesiones | Propias: token aleatorio en una cookie httpOnly; en la base solo su SHA-256 | — |
| Correos | **Brevo** (API HTTP con `fetch`, sin SDK) | Brevo Free (300 correos/día) |
| Pruebas | Vitest | — |

Todo es gratuito. No hay servicios de pago ni pruebas que expiren.

## Cómo correrlo en local

Requisitos: **Node 24.2 o superior** (los scripts de base de datos son `.ts` que Node ejecuta directo) y una base Postgres en Neon.

1. Instala las dependencias.
   ```bash
   npm install
   ```
2. Copia el archivo de variables y llénalo (ver la tabla de abajo).
   ```bash
   cp .env.example .env.local
   ```
3. Crea las tablas.
   ```bash
   npm run db:migrate
   ```
4. Crea los tres roles iniciales con sus permisos (los permisos son una lista fija en el código). Es idempotente.
   ```bash
   npm run db:seed
   ```
5. Crea el primer administrador. Si Brevo está configurado, la contraseña temporal le llega por correo; si no, se imprime **una sola vez**. Al entrar pide cambiarla.
   ```bash
   npm run db:crear-admin -- --email admin@ejemplo.com --nombre "Ana Admin"
   ```
6. Arranca el servidor de desarrollo.
   ```bash
   npm run dev
   ```
7. Abre http://localhost:3000/login, entra con el administrador y ve a **Sincronización** → "Sincronizar ahora". La primera corrida descarga 1,000 clientes, 3,047 pedidos y 3,475 pagos en unos 20 segundos (76 requests).

Para probar el portal, abre un cliente en el panel → **Generar acceso**. Luego entra en http://localhost:3000/portal/login con el correo del cliente y la contraseña temporal.

### Scripts

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Pruebas (Vitest), sin base de datos |
| `npm run typecheck` | Revisión de tipos |
| `npm run build` | Build de producción (`next build`). En Vercel, `vercel.json` corre antes typecheck, pruebas y `src/db/preparar-despliegue.ts` (migraciones, seed y administrador inicial) |
| `npm run db:generate` | Genera una migración nueva a partir de `src/db/schema.ts` |
| `npm run db:migrate` | Aplica las migraciones de `drizzle/` |
| `npm run db:seed` | Roles iniciales con sus permisos |
| `npm run db:crear-admin` | Crea un administrador con contraseña temporal. Con Brevo configurado se la envía por correo (el enlace usa `APP_URL`); si no, la imprime una vez |

## Variables de entorno

Van en `.env.local` en local y en **Settings → Environment Variables** en Vercel. Ninguna lleva el prefijo `NEXT_PUBLIC_`, así que **nunca llegan al navegador**. `.env.local` está en `.gitignore`; solo se sube [`.env.example`](.env.example), sin valores reales.

| Variable | Para qué | De dónde sale |
|---|---|---|
| `DATABASE_URL` | Conexión a Postgres | Neon → Connection details → *Pooled connection* (con `?sslmode=require`) |
| `FAKEAPI_KEY` | API key de fakeapi.dev (1,000 requests/hora). **Solo la usa el módulo `sync`, en el servidor.** | https://fakeapi.dev/register |
| `CRON_SECRET` | Protege `/api/cron/sync`: Vercel Cron manda `Authorization: Bearer <CRON_SECRET>` | `openssl rand -hex 32` |
| `BLOB_READ_WRITE_TOKEN` | Subir y borrar fotos de recompensas | Vercel → Storage → Blob (se crea al conectar el almacén) |
| `BREVO_API_KEY` | *(Opcional)* Enviar por correo las contraseñas temporales. **Solo servidor.** Sin ella, las contraseñas se muestran en pantalla | Brevo → SMTP & API → API keys |
| `CORREO_REMITENTE` | *(Opcional, va con la anterior)* Correo del remitente; debe estar verificado en Brevo | Brevo → Senders, domains & dedicated IPs |
| `CORREO_REMITENTE_NOMBRE` | *(Opcional)* Nombre del remitente. Por defecto "Programa de lealtad" | — |
| `ADMIN_INICIAL_EMAIL`, `ADMIN_INICIAL_NOMBRE` | *(Opcional)* Administrador inicial automático: al arrancar, si no existe, se crea y su contraseña temporal se le envía por correo. Requiere Brevo | — |
| `APP_URL` | Dirección pública de la app para el enlace "Entrar" de los correos. Sin ella se usa `http://localhost:3000` | En Vercel: `https://<tu-proyecto>.vercel.app` |

Cada variable se valida al usarse (`leerVariable` en `src/lib/env.ts`). Si falta una, el error dice cuál, sin mostrar su valor.

## Diagramas

### Arquitectura

Fuente: [docs/arquitectura.mmd](docs/arquitectura.mmd).

```mermaid
flowchart LR
    subgraph Personas
        EQ["Equipo interno<br/>Administrador · Gerente · Atención"]
        CL["Clientes de la tienda"]
        EV["Evaluador"]
    end

    subgraph VERCEL["Vercel Hobby · una app Next.js 16 (monolito modular)"]
        subgraph PAGINAS["Páginas (React Server Components)"]
            PANEL["/panel/*<br/>panel interno"]
            PORTAL["/portal/*<br/>portal del cliente"]
        end

        subgraph API["Route handlers"]
            APANEL["/api/auth/* · /api/panel/*<br/>cookie sesion_panel + permiso (403)"]
            APORTAL["/api/portal/*<br/>cookie sesion_portal"]
            VAL["/api/fidelizacion/*<br/>Bearer token + CORS"]
            CRON["/api/cron/sync<br/>Bearer CRON_SECRET"]
        end

        subgraph MOD["src/modules"]
            AUTH["auth · permisos · portal<br/>sesiones, roles, guardas"]
            CLI["clientes<br/>consultas de lectura"]
            PUNTOS["puntos<br/>reglas puras de la sección 4"]
            REC["recompensas<br/>canje en transacción"]
            SYNC["sync<br/>paginación, 429, idempotente"]
            VALM["validacion<br/>formato de la sección 6"]
            MAIL["correo<br/>contraseñas temporales"]
        end
    end

    VC["Vercel Cron<br/>diario 12:00 UTC"]
    FAKE["fakeapi.dev<br/>/users · /orders · /payments"]
    DB[("Neon Postgres<br/>Drizzle ORM")]
    BLOB["Vercel Blob<br/>fotos de recompensas"]
    BREVO["Brevo<br/>correos transaccionales"]

    EQ -- "HTTPS + cookie httpOnly" --> PANEL
    EQ --> APANEL
    CL -- "HTTPS + cookie httpOnly" --> PORTAL
    CL --> APORTAL
    EV -- "HTTPS + Authorization: Bearer" --> VAL
    VC -- "HTTPS + CRON_SECRET" --> CRON

    PANEL --> AUTH
    PANEL --> CLI
    PORTAL --> AUTH
    PORTAL --> REC
    APANEL --> AUTH
    APANEL --> REC
    APANEL -- "botón Sincronizar" --> SYNC
    APORTAL --> AUTH
    APORTAL --> REC
    VAL --> VALM
    VALM --> CLI
    CRON --> SYNC
    SYNC --> PUNTOS

    SYNC -- "HTTPS + FAKEAPI_KEY (solo servidor)" --> FAKE
    REC -- "put / del (BLOB_READ_WRITE_TOKEN)" --> BLOB
    APANEL --> MAIL
    MAIL -- "HTTPS + BREVO_API_KEY (solo servidor)" --> BREVO
    PORTAL -. "el navegador carga la foto pública" .-> BLOB

    AUTH -- "SQL" --> DB
    CLI -- "SQL" --> DB
    REC -- "SQL: transacción + FOR UPDATE" --> DB
    SYNC -- "SQL: una transacción por corrida" --> DB
```

- **Una sola app** (monolito modular). Las páginas y rutas en `src/app` son delgadas: revisan la sesión y el permiso, y llaman a un módulo en `src/modules/*`, donde está la lógica.
- El panel y el portal **solo leen de nuestra base**. Únicamente la sincronización habla con fakeapi.dev.
- La API key, el `CRON_SECRET`, el token de Blob y la key de Brevo solo existen en el servidor.

### Modelo de datos

Fuente: [docs/modelo_datos.mmd](docs/modelo_datos.mmd). El esquema completo, con tipos, valores por defecto y reglas CHECK, está en [docs/schema.dbml](docs/schema.dbml) (se puede pegar en dbdiagram.io) y en `src/db/schema.ts`.

```mermaid
erDiagram
    roles ||--o{ role_permissions : "tiene"
    roles ||--o{ internal_users : "rol de"
    internal_users |o--o{ role_permissions : "asignó"
    internal_users ||--o{ api_tokens : "creó"
    internal_users |o--o{ sync_runs : "lanzó (null = cron)"

    clients ||--o{ orders : "hizo"
    clients ||--o{ payments : "pagó"
    orders |o--o{ payments : "metadata.order_id"

    clients ||--o{ point_movements : "historial de puntos"
    clients ||--|| portal_accounts : "cuenta del portal"
    clients ||--o{ redemptions : "canjeó"
    rewards ||--o{ redemptions : "se canjea en"
    redemptions ||--o| coupons : "emite (descuentos)"
    clients ||--o{ coupons : "recibe (canje o regalo)"
    rewards ||--o{ coupons : "da el descuento"

    roles {
        serial id PK
        varchar name UK
        boolean is_system
    }
    role_permissions {
        int role_id PK,FK
        varchar permission PK "nombre de la lista del código"
        int assigned_by FK
    }
    internal_users {
        serial id PK
        varchar email UK
        varchar password_hash "bcrypt"
        int role_id FK
        boolean is_active
        boolean must_change_password
    }
    sessions {
        varchar id PK "SHA-256 del token"
        varchar account_type "internal | portal"
        int account_id
        timestamptz expires_at
        timestamptz revoked_at
    }
    login_attempts {
        bigserial id PK
        varchar email
        varchar account_type
        boolean succeeded
        timestamptz blocked_until
    }
    audit_log {
        bigserial id PK
        varchar actor_type
        int actor_id
        varchar action
        jsonb detail
    }
    api_tokens {
        serial id PK
        varchar token_hash UK "SHA-256"
        int created_by FK
        timestamptz revoked_at
        timestamptz last_used_at
    }
    sync_runs {
        bigserial id PK
        varchar source "cron | manual"
        int started_by FK
        int requests
        varchar status "running | success | partial | failed"
        jsonb summary
    }
    clients {
        int id PK "id de /users"
        varchar email
        date dob
        varchar level "caché"
        int points "caché: ganados"
        numeric spend_12m "caché"
        date last_activity_date "caché"
    }
    orders {
        int id PK "id de /orders"
        int client_id FK
        varchar status
        varchar payment_status
        date local_date "UTC-6"
    }
    payments {
        int id PK "id de /payments"
        int client_id FK
        int order_id FK
        numeric amount
        varchar currency
        numeric mxn_amount "null si moneda no soportada"
        varchar status
        date local_date "UTC-6"
    }
    point_movements {
        bigserial id PK
        int client_id FK
        date date
        varchar type "pago | reembolso | bono_orden_entregada | canje | devolucion"
        varchar reference "UNIQUE con type"
        int points
    }
    portal_accounts {
        serial id PK
        int client_id FK,UK
        varchar status "no_access | active"
        varchar password_hash
        boolean must_change_password
    }
    rewards {
        serial id PK
        varchar type "product | discount"
        int points_required
        int stock "null = ilimitado"
        varchar min_level
        int per_client_limit
        boolean is_active
        text photo_url "Vercel Blob"
    }
    redemptions {
        serial id PK
        int client_id FK
        int reward_id FK
        int points
        varchar status "pending | delivered | cancelled | coupon_issued"
    }
    coupons {
        serial id PK
        int redemption_id FK,UK "null si es de regalo"
        int client_id FK
        int reward_id FK
        varchar origin "canje | riesgo | cumpleanos"
        varchar code UK "LEAL-XXXX-XXXX"
        varchar status "active | used | expired | cancelled"
        date expires_at
    }
```

Las tablas se agrupan en cuatro bloques:

- **Acceso:** usuarios internos, roles, permisos, sesiones, intentos de login, tokens y bitácora.
- **Datos de la fuente:** `clients`, `orders` y `payments`, con el mismo `id` que en fakeapi.dev.
- **Lealtad:** `point_movements` es el **historial**, del que salen los saldos.
- **Portal y recompensas:** cuentas del portal, recompensas, canjes y cupones.

`clients.points`, `level`, `spend_12m` y `last_activity_date` son cachés que recalcula cada sincronización. Los puntos disponibles no se guardan: son la suma de los movimientos.

## Decisiones principales (y por qué)

El registro completo, fase por fase, está en [docs/DECISIONES.md](docs/DECISIONES.md). Estas son las que más pesan:

| Decisión | Por qué |
|---|---|
| Monolito modular en Next.js, desplegado en Vercel | Un solo despliegue, gratis, fácil de explicar. Rutas delgadas y lógica en `src/modules/*`. |
| Neon con el driver `Pool` (WebSocket), no el HTTP | El canje y la sincronización necesitan transacciones interactivas. |
| Historial de puntos en `point_movements` con `UNIQUE (type, reference)` (`pago:3220`, `orden:3047`, `canje:18`) | Los saldos se derivan del historial. La llave única hace que sincronizar dos veces no duplique puntos. |
| `puntos` = pago + reembolso + bono; `puntos_disponibles` = suma de **todos** los movimientos (con canje y devolución) | Coincide con las definiciones del PDF. No hay columna de saldo que pueda desincronizarse. |
| Reglas de la sección 4 como funciones puras, con dinero en centavos enteros y fechas en UTC−6 fijo | Se prueban sin base de datos y sin errores de punto flotante. Nunca usan la fecha de hoy: siempre el corte 2026-04-30. |
| Sincronización: descarga todo, valida con Zod y escribe en **una transacción** (datos y puntos juntos). Los upserts solo escriben si algo cambió. | Si falla a la mitad, la base queda como estaba. Una segunda corrida sin cambios escribe 0 filas. |
| La sync nunca borra ni toca movimientos `canje`/`devolucion` | El PDF pide que sincronizar no borre ni altere canjes. |
| 429: espera `Retry-After`/`X-RateLimit-Reset` (máximo 60 s); 5xx con backoff; los tres recursos se descargan en paralelo | 76 requests por corrida, unos 20 s, dentro de los 300 s de Vercel Hobby y lejos del límite de 1,000/h. |
| Candado de una sola corrida: índice único parcial `WHERE status = 'running'` | Dos sincronizaciones simultáneas (cron + botón) no se pisan; la segunda recibe 409. |
| Canje en transacción con `SELECT ... FOR UPDATE` sobre el cliente y luego la recompensa, siempre en ese orden | Dos canjes de la última unidad van en fila: uno gana y el otro ve stock 0. El saldo nunca queda negativo y el orden fijo evita deadlocks. |
| Sesiones propias: token aleatorio en una cookie httpOnly; en la base solo su SHA-256; 8 h; cookies separadas para panel y portal | Pocas piezas y fácil de explicar. Una fuga de la base no da sesiones válidas. |
| Permisos como lista fija en código (no hay tabla de permisos: `role_permissions` guarda el nombre); roles editables en la base. Toda ruta pasa por `conPermiso` (401/403) y toda página por `requerirPermiso` | El PDF pide 403 real en el servidor; ocultar botones no basta. |
| El portal toma el `clientId` **solo de la sesión** | Aislamiento: cambiar ids en la URL o en el cuerpo no da acceso a otro cliente. |
| Contraseñas temporales y tokens aleatorios, mostrados una vez; solo se guarda el hash (bcrypt para contraseñas, SHA-256 para tokens) | Requisito del PDF. Los tokens tienen alta entropía, así que no necesitan bcrypt. |
| Bloqueo tras 5 fallos en 15 min, para panel y portal, en `login_attempts` | Un solo mecanismo para los dos tipos de cuenta. |
| CORS `*` solo en `/api/fidelizacion/*`; `OPTIONS` sin token | El evaluador llama desde un navegador. Es seguro porque esos endpoints no usan cookies. |
| Fotos en Vercel Blob público, validadas por sus primeros bytes y con máximo 2 MB | Son fotos de catálogo. El tipo que manda el navegador se puede falsificar. |

Lo que se encontró en los datos reales de la fuente (pedidos inexistentes, tipos mezclados, fechas que cruzan el corte por la zona horaria, etc.) está en [docs/inconsistencias.md](docs/inconsistencias.md).

### Puntos extra (opcionales del PDF)

| Opcional | Estado |
|---|---|
| Pruebas automatizadas de las reglas de puntos | Hecho (`src/modules/puntos/*.test.ts`) |
| Bitácora de auditoría (logins, sincronizaciones, usuarios, roles, tokens, canjes) | Hecho (`audit_log`) |
| Bloqueo temporal tras intentos fallidos (equipo y clientes) | Hecho |
| Reporte de datos inconsistentes de la fuente | Hecho ([docs/inconsistencias.md](docs/inconsistencias.md)) |
| Sincronización incremental | Parcial: siempre descarga todo (76 requests), pero solo escribe y recalcula lo que cambió |
| Cupón de regalo a clientes en riesgo o de cumpleaños | Hecho: botón en cada lista, se ve en el portal y se imprime en el log ([fase 12](docs/fases/12_cupones_regalo_y_productos.md)) |
| Importar `/products` al catálogo | Hecho: botón en Recompensas, entran inactivos ([fase 12](docs/fases/12_cupones_regalo_y_productos.md)) |
| Notificaciones en el portal | No se hizo |

## API del panel: clientes paginados

Además de las pantallas, el panel expone los datos de **todos los clientes, paginados**, con el mismo formato `{ data, meta }` de fakeapi.dev:

| Ruta | Qué devuelve |
|---|---|
| `GET /api/panel/clientes?page=N&per_page=M` | Una página de clientes, ordenados por id: nivel, puntos, disponibles, gasto (solo con `ver_montos`), última actividad, riesgo y cumpleaños. Sin parámetros, página 1 de 100; `per_page` máximo 1000. Permiso `buscar_cliente`. |
| `POST /api/panel/sync` y `/api/cron/sync` | Si la corrida termina bien, además del resumen traen `clientes`: la página 1 con los puntos **recién recalculados**. Las demás páginas se piden a la ruta anterior. |

En **Sincronización**, al terminar una corrida aparece la tabla "Clientes actualizados" con esa paginación.

## Seguridad

- **API key de fakeapi.dev:** solo se usa en `src/modules/sync` (servidor). No está en el repositorio, ni en el navegador, ni en los logs, ni en `sync_runs`.
- **Endpoints:** cada uno revisa sesión y permiso en el servidor (401/403). Una prueba recorre la matriz completa de permisos por ruta: `src/app/api/panel/permisos-rutas.test.ts`.
- **CSRF:** cookies `sameSite=lax` y revisión del header `Origin` en todo lo que cambia datos.
- **Errores:** las respuestas 500 no muestran detalles internos.
- **Credenciales de prueba:** solo van en el correo de entrega, nunca en el repositorio.
- **Contraseñas temporales por correo (Brevo):** al crear un usuario del panel o restablecer su contraseña se envía siempre; al generar el acceso de un cliente, quien lo genera elige. La contraseña se entrega por **un solo camino**: si el correo salió, la respuesta de la API ya no la trae; si no se pidió o falló, se muestra en pantalla una vez. Ni la bitácora ni los logs guardan el contenido del correo.

## Endpoints de validación

Genera un token en **Panel → Tokens de API**. Se muestra una sola vez.

```bash
curl -H "Authorization: Bearer <token>" https://<tu-proyecto>.vercel.app/api/fidelizacion/clientes/241
```

```bash
curl -H "Authorization: Bearer <token>" https://<tu-proyecto>.vercel.app/api/fidelizacion/riesgo
```

```bash
curl -H "Authorization: Bearer <token>" https://<tu-proyecto>.vercel.app/api/fidelizacion/cumpleanos
```

Sin token, o con uno inválido o revocado, responden 401. Por defecto las listas vienen completas, como pide el PDF. Con `?page=N&per_page=M` (máximo 1000) vienen paginadas como `{ data, meta }`, el mismo formato de fakeapi.dev; en `/clientes/{id}` se paginan los movimientos y se agrega `movimientos_meta`. Detalle en [docs/fases/08_endpoints_validacion.md](docs/fases/08_endpoints_validacion.md).

## Pruebas

```bash
npm test
```

Son unas 380 pruebas y no necesitan base de datos. Cubren:

- las reglas de puntos con sus fronteras (nivel, corte, 90 días, zona horaria, reembolsos);
- la lectura de la fuente y los reintentos ante 429;
- contraseñas, sesiones y el bloqueo por intentos;
- la matriz de permisos de todas las rutas del panel;
- el aislamiento del portal;
- las reglas del canje y los cupones;
- el formato de los endpoints de validación.

Además, cada fase se verificó contra Neon con peticiones HTTP reales y consultas SQL independientes. Los resultados están en cada `docs/fases/NN_*.md`.

## Estructura

```
src/
  app/                 páginas y rutas (delgadas: sesión, permiso y llamada al módulo)
    panel/  portal/  login/
    api/auth  api/panel  api/portal  api/fidelizacion  api/cron
  modules/             la lógica, por dominio (cada uno con su README)
    auth/          contraseñas, sesiones, login y bloqueo
    permisos/      catálogo de permisos, roles, usuarios, tokens y guardas
    sync/          cliente de fakeapi.dev, validación y guardado
    puntos/        reglas de la sección 4 y recálculo
    clientes/      consultas del panel y de la API
    recompensas/   catálogo, canje, cupones, cupones de regalo e importación de /products
    portal/        cuentas, login y sesión del cliente
    validacion/    token Bearer, CORS y formato de la sección 6
    correo/        envío con Brevo, plantillas y entrega de contraseñas
  db/                  esquema Drizzle, seed, crear-admin y conexión
  lib/                 utilidades (env, http, csv, formato, auditoría)
drizzle/               migraciones SQL
docs/                  decisiones, inconsistencias, diagramas, despliegue y una guía por fase
```

## Documentación

| Archivo | Contenido |
|---|---|
| [docs/00_entendimiento.md](docs/00_entendimiento.md) | Lo que se entendió del PDF, supuestos y ambigüedades |
| [docs/fases/](docs/fases/) | Una guía por fase: qué se hizo, qué archivo hace qué, cómo probarlo y los conceptos |
| [docs/DECISIONES.md](docs/DECISIONES.md) | Todas las decisiones y su porqué |
| [docs/inconsistencias.md](docs/inconsistencias.md) | Reporte de datos inconsistentes de la fuente |
| [docs/schema.dbml](docs/schema.dbml) | Esquema completo de la base |
| [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md) | Checklist para publicar en Vercel y preparar la entrega |
