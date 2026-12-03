# Fase 0 · Base del proyecto

## Qué se hizo

Se creó el esqueleto del proyecto: un solo proyecto **Next.js (App Router) + TypeScript** que se
desplegará en Vercel, con Drizzle (base de datos), Zod (validación) y Vitest (pruebas).
Todavía no hay tablas, login ni lógica de negocio: solo la base sobre la que se construye todo.

El proyecto se armó **a mano** (sin `create-next-app`) para que cada archivo tenga un motivo claro y
no haya dependencias que no se usan (sin Tailwind ni ESLint).

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `package.json` | Dependencias y comandos (`dev`, `build`, `test`, `typecheck`, `db:generate`, `db:migrate`). |
| `tsconfig.json` | Configuración de TypeScript en modo estricto y el alias `@/` → `src/`. |
| `next.config.ts` | Configuración de Next. Solo apaga el header `X-Powered-By`. |
| `vitest.config.ts` | Configura las pruebas: corren en Node y buscan `src/**/*.test.ts`. |
| `drizzle.config.ts` | Le dice a `drizzle-kit` dónde está el esquema (`src/db/schema.ts`) y dónde escribir migraciones (`drizzle/`). Carga `.env.local` con `process.loadEnvFile` (nativo de Node). |
| `.env.example` | Las 4 variables de entorno, con explicación y valores falsos. Se copia a `.env.local`. |
| `.gitignore` | Evita subir `node_modules`, `.next`, y **cualquier `.env*` excepto `.env.example`**. |
| `src/lib/env.ts` | Lee y valida cada variable con Zod (`leerVariable`). Si falta, el error dice cuál **sin mostrar su valor**. |
| `src/lib/env.test.ts` | Pruebas de la validación de variables. |
| `src/db/index.ts` | Crea la conexión a Neon con Drizzle (`Pool` por WebSocket, porque los canjes necesitan transacciones). |
| `src/db/schema.ts` | Vacío por ahora; en la fase 1 aquí van las tablas. |
| `src/app/layout.tsx`, `page.tsx`, `globals.css` | Página mínima para comprobar que Next compila. |
| `src/modules/*/README.md` | Una carpeta por módulo (`auth`, `permisos`, `sync`, `puntos`, `canjes`, `portal`, `api`) con lo que hará y en qué fase. |
| `docs/00_entendimiento.md` | Resumen de la prueba, supuestos y ambigüedades. |
| `docs/DECISIONES.md` | Cada decisión tomada y su porqué. |
| `docs/arquitectura.mmd`, `docs/referencia/*` | Copias del diagrama de arquitectura, del modelo de datos y del PDF. |

## Cómo probarlo

```bash
npm install
```

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run build
```

```bash
npm run dev
```

Con `npm run dev` se abre `http://localhost:3000` y se ve "Base del proyecto lista (fase 0)".
Para las fases siguientes: `cp .env.example .env.local` y llenar los valores reales (nunca subir ese archivo).

Resultado actual: **5 pruebas en verde**, `typecheck` sin errores y `build` correcto.

## Conceptos que aparecen

- **App Router**: en Next.js, cada carpeta dentro de `src/app` es una ruta; `page.tsx` es la página y
  `layout.tsx` lo que la envuelve.
- **Monolito modular**: una sola aplicación desplegable, pero con el código separado por módulos de
  dominio para que cada parte sea fácil de encontrar y explicar.
- **Variables de entorno de servidor**: las que no empiezan con `NEXT_PUBLIC_` nunca se envían al
  navegador. Por eso `FAKEAPI_KEY` y `CRON_SECRET` están seguras mientras solo se lean en el servidor.
- **Validar al usar, no al importar**: `leerVariable("X")` valida una variable cuando se pide (no todas al
  importar). Así `next build` funciona sin variables configuradas, y el login funciona aunque falte la de
  Vercel Blob. (Ajustado en la fase 2; antes se validaban las cuatro juntas.)
- **Driver de Neon**: el driver HTTP es rápido pero no permite transacciones con varias consultas;
  el `Pool` por WebSocket sí. El canje (fase 7) necesita una transacción real.
- **Migraciones**: archivos SQL que `drizzle-kit generate` crea a partir de `schema.ts` y que
  `drizzle-kit migrate` aplica en orden a la base.

## Notas

- `npm audit` reporta 4 avisos *moderate* en `esbuild`, que llega a través de `drizzle-kit`. Es una
  herramienta **solo de desarrollo** (no se despliega). `npm audit fix --force` bajaría `drizzle-kit`
  a una versión muy vieja, así que no se aplica.
- `bcryptjs` y `@vercel/blob` se instalan en las fases 2 y 7, cuando haya código que los use.
- `next build` agregó `.next/dev/types/**/*.ts` al `include` de `tsconfig.json`; es automático y normal.
