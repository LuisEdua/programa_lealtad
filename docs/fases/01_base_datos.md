# Fase 1 · Base de datos

> **Cambio posterior (fase 10):** la tabla `permissions` se eliminó; los permisos son solo la lista del
> código y `role_permissions` guarda su nombre. Hoy son 16 tablas. Ver `docs/fases/10_paginacion_diseno.md`.

## Qué se hizo

1. Se pasó el diagrama `docs/referencia/modelo_datos.png` a texto: **`docs/schema.dbml`**. Ese archivo es
   ahora la fuente del modelo (se puede pegar en dbdiagram.io para verlo).
2. Se escribieron las **17 tablas** en Drizzle (`src/db/schema.ts`) con las mismas columnas y tipos.
3. Se agregaron **30 restricciones `CHECK`** en SQL e índices para las llaves foráneas.
4. Se generó la **migración inicial** `drizzle/0000_inicial.sql`.
5. Se creó el **catálogo fijo de permisos y roles** (`src/modules/permisos/catalogo.ts`) y un **seed**
   que lo carga en la base.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `docs/schema.dbml` | El modelo de datos en texto: tablas, columnas, relaciones y notas de cada CHECK. |
| `src/db/schema.ts` | Las mismas tablas en código Drizzle. De aquí sale la migración y los tipos de TypeScript. |
| `drizzle/0000_inicial.sql` | La migración: el SQL que crea todo. Generada, no se edita a mano. |
| `drizzle/meta/*` | Lo que Drizzle usa para saber qué cambió en la próxima migración. |
| `src/modules/permisos/catalogo.ts` | Los 12 permisos (constante `PERMISOS`) y los 3 roles iniciales con sus permisos. |
| `src/db/seed.ts` | Crea los roles iniciales y les asigna sus permisos (por nombre) en `role_permissions`. Los permisos en sí no se guardan: son la lista del código. |
| `src/db/schema.test.ts` | Revisa que existan las tablas (hoy 16), el `UNIQUE (type, reference)` y los CHECK clave. |
| `src/modules/permisos/catalogo.test.ts` | Revisa los permisos de cada rol contra la tabla de la sección 3. |
| `docs/inconsistencias.md` | Datos raros que ya se vieron en la fuente (se completa en la fase 4). |

### Grupos de tablas

- **Acceso**: `internal_users`, `roles`, `role_permissions`, `sessions`, `login_attempts`,
  `api_tokens`, `audit_log`.
- **Fuente**: `clients`, `orders`, `payments`. Su `id` es el mismo de fakeapi.dev (por eso es `integer` y
  no `serial`), y así un upsert por `id` nunca duplica.
- **Lealtad**: `point_movements` (el historial) y `sync_runs` (bitácora de sincronizaciones).
- **Portal y recompensas**: `portal_accounts`, `rewards`, `redemptions`, `coupons`.

### Las restricciones más importantes

| Restricción | Qué evita |
|---|---|
| `point_movements UNIQUE (type, reference)` | Que sincronizar dos veces duplique puntos. `pago:3220` solo puede existir una vez como `pago` y una vez como `reembolso`. |
| `point_movements_type_sign_check` | Movimientos con signo equivocado (un `canje` positivo) o de 0 puntos. |
| `rewards_stock_check` | Stock negativo. Junto con el `UPDATE ... WHERE stock > 0` de la fase 7, impide vender de más. |
| `rewards_product_check` / `rewards_discount_check` | Un producto sin stock definido, o un descuento sin valor, sin vigencia o de más de 100 %. |
| `portal_accounts_password_check` | Una cuenta de portal activa sin contraseña. |
| `coupons_code_check` | Códigos que no tengan el formato `LEAL-XXXX-XXXX`. |
| `redemptions_cancelled_check` | Un canje cancelado sin fecha de cancelación. |

Las tablas de la fuente **no** tienen CHECK en estados: si fakeapi.dev manda un estado raro, se guarda
igual y la regla simplemente no da puntos. La validación de esos datos está en el código (fase 4).

## Cómo probarlo

Pruebas sin base de datos:

```bash
npm test
```

Con una base real en Neon (crear `.env.local` con `DATABASE_URL` a partir de `.env.example`):

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

El seed se puede correr las veces que quieras: no duplica nada. Para regenerar la migración después de
cambiar `schema.ts`:

```bash
npm run db:generate
```

### Lo que ya se verificó

- **16 pruebas en verde**, `typecheck` y `build` sin errores.
- La migración se aplicó en un **Postgres 14 local temporal** y después **en Neon**: crea 17 tablas y 30 CHECK.
  (Una versión anterior de este archivo decía 32: ese conteo local incluía 2 restricciones de sistema de Postgres.)
- Se probaron 20 inserciones contra la base: las válidas entran y las inválidas se rechazan con la
  restricción correcta (movimiento duplicado, signo equivocado, stock negativo, descuento de 150 %,
  nivel "Platino", cuenta activa sin contraseña, `order_id` inexistente, cupón con formato incorrecto).
- El seed corrió **dos veces**: Administrador 12 permisos, Gerente 8, Atención a clientes 5, sin
  duplicados. Si el administrador le quita un permiso al Gerente y se vuelve a correr el seed, el
  cambio se respeta.
- En Neon (fase 2): `db:migrate` aplicó la migración y `db:seed` corrió dos veces con el mismo resultado
  (Administrador 12, Gerente 8, Atención a clientes 5).

## Conceptos que aparecen

- **Migración**: archivo SQL versionado que lleva la base de un estado al siguiente. Drizzle la genera
  comparando `schema.ts` con la última foto guardada en `drizzle/meta`.
- **Restricción CHECK**: una condición que Postgres revisa en cada INSERT/UPDATE. Si no se cumple,
  rechaza la fila. Es la última defensa si el código tiene un error.
- **UNIQUE compuesto**: la combinación de dos columnas no se puede repetir. Es la base de la
  idempotencia: el sync hace `INSERT ... ON CONFLICT DO NOTHING` y el segundo intento no hace nada.
- **Seed idempotente**: `ON CONFLICT DO NOTHING / DO UPDATE` permite correrlo muchas veces con el mismo
  resultado.
- **`excluded`**: en un `ON CONFLICT DO UPDATE`, `excluded` es la fila que se intentó insertar.
- **Hash de token con SHA-256**: un token aleatorio de 32 bytes no se puede adivinar, así que basta un
  hash rápido. Las contraseñas (que eligen personas) usan bcrypt, que es lento a propósito.
- **`import.meta.main`**: es `true` solo cuando el archivo se ejecuta directamente con `node`; así el seed
  también se puede importar desde otro archivo sin que se ejecute solo.

## Notas

- `package.json` ahora exige **Node 24.2 o mayor**: Node ejecuta `.ts` directamente y soporta
  `import.meta.main` desde esa versión. Vercel usa Node 24.
- `tsconfig.json` ganó `allowImportingTsExtensions` para que el seed pueda importar `./schema.ts`.
