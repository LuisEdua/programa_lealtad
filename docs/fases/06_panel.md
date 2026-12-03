# Fase 6 · Panel

## Qué se hizo

- **Resumen** en Inicio: total de clientes, clientes por nivel y top 10 por puntos (permiso
  `ver_resumen`).
- **Clientes**: búsqueda por nombre, correo o número, y **ficha** con puntos ganados y disponibles,
  nivel, última actividad, aviso de riesgo o cumpleaños e historial de movimientos (`buscar_cliente`).
  Con `ver_montos` la ficha además muestra el gasto de 12 meses y los pagos y pedidos.
- **En riesgo** y **Cumpleaños**: listas completas, sin paginar (`ver_listas`).
- **Exportar CSV** de riesgo, cumpleaños y clientes (`exportar_csv` + el permiso de ver esos datos).
- Menú con las nuevas opciones, filtrado por permisos como en la fase 3.

| Pantalla | Ruta | Permiso |
|---|---|---|
| Resumen | `/panel` | `ver_resumen` (sin él, solo el saludo) |
| Búsqueda | `/panel/clientes?q=...` | `buscar_cliente` |
| Ficha | `/panel/clientes/{id}` | `buscar_cliente`; montos con `ver_montos` |
| En riesgo | `/panel/riesgo` | `ver_listas` |
| Cumpleaños | `/panel/cumpleanos` | `ver_listas` |
| CSV | `/api/panel/reportes/{riesgo,cumpleanos,clientes}` | `exportar_csv` + `ver_listas` o `buscar_cliente` |

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/clientes/consultas.ts` | Todas las lecturas: `obtenerResumen`, `buscarClientes`, `obtenerDetalleCliente`, `obtenerMontosCliente`, `listarEnRiesgo`, `listarCumpleanos`, `listarClientesParaReporte`. La fase 8 las reutiliza. |
| `src/modules/clientes/consultas.test.ts` | Orden y filtro de las listas, y escape de comodines de búsqueda. |
| `src/lib/csv.ts` | Arma el CSV (comillas, fórmulas neutralizadas) y la respuesta de descarga. |
| `src/lib/formato.ts` | Pesos (`$184,220.35`), enteros con comas y nombres de los tipos de movimiento. |
| `src/app/panel/page.tsx` | Inicio con el resumen. |
| `src/app/panel/clientes/page.tsx` | Búsqueda. |
| `src/app/panel/clientes/[id]/page.tsx` | Ficha del cliente. |
| `src/app/panel/riesgo/page.tsx`, `cumpleanos/page.tsx` | Las dos listas. |
| `src/app/api/panel/reportes/[reporte]/route.ts` | Descarga de CSV. Registra `exportar_csv` en la bitácora. |
| `src/app/api/panel/permisos-rutas.test.ts` | Ahora también prueba la ruta de CSV por rol, y los casos "exporta pero no puede ver". |

## Puntos ganados vs disponibles

- **Ganados** (`clients.points`): los de la sección 4, sin restar canjes. Los calcula el motor.
- **Disponibles**: la suma de **todos** los movimientos del cliente, incluidos `canje` (negativo) y
  `devolucion` (positivo) de la fase 7. Hoy son iguales porque todavía no hay canjes.

## Cómo se protegen los montos

La ficha decide en el servidor qué consultar:

```ts
const verMontos = usuario.permisos.has(PERMISOS.VER_MONTOS);
const montos = verMontos ? await obtenerMontosCliente(cliente.id) : null;
```

Sin el permiso, los pagos y pedidos **ni siquiera se leen** de la base, y el HTML que llega al
navegador no los contiene. No es un botón escondido: el dato no sale del servidor.

## Un error que encontró la verificación

En la primera prueba contra Neon la lista de riesgo tenía 345 clientes; el SQL de la fase 5 decía 279.
La causa:

```ts
sql`exists (select 1 from ${payments} where ${payments.clientId} = ${clients.id} ...)`
```

En una consulta de una sola tabla Drizzle escribe las columnas sin el nombre de la tabla, y eso quedó
como `"client_id" = "id"`. Dentro de la subconsulta Postgres busca `"id"` primero en `payments`, así
que comparaba cada pago consigo mismo, y casi siempre encontraba alguno. Se corrigió escribiendo la subconsulta con
nombres completos:

```sql
exists (select 1 from payments p where p.client_id = "clients"."id" and ...)
```

Las pruebas unitarias no podían verlo porque prueban la regla (`evaluarRiesgo`), no el SQL. Por eso
cada fase se compara también contra SQL escrito aparte.

## Cómo probarlo

```bash
npm test
```

Con `npm run dev`:

1. Entrar como Administrador → Inicio muestra 1,000 clientes, los tres niveles y el top 10.
2. **Clientes** → buscar "Kaja" → abrir una ficha.
3. **En riesgo** → 279 clientes, el primero con 354 días. **Descargar CSV**.
4. Entrar como Atención a clientes → la ficha no muestra gasto, pagos ni pedidos, y no aparece
   "Descargar CSV". Abrir `/api/panel/reportes/riesgo` directo → 403.

### Lo que ya se verificó

- **193 pruebas en verde** y `typecheck` sin errores.
- **Contra Neon**, con un usuario de prueba de cada rol (Gerente y Atención se reactivaron para la
  prueba y se volvieron a desactivar):

  | Prueba | Administrador | Gerente | Atención |
  |---|---|---|---|
  | Inicio, búsqueda, ficha, riesgo, cumpleaños | 200 | 200 | 200 |
  | Ficha muestra gasto, pagos y pedidos | Sí | Sí | **No** |
  | CSV de riesgo, cumpleaños y clientes | 200 | 200 | **403** |
  | Cliente inexistente o id no numérico | 404 | 404 | 404 |
  | Sin sesión | Página → login; CSV → 401 | | |

  | Dato | Resultado |
  |---|---|
  | Resumen | 1,000 clientes: Bronce 505, Plata 427, Oro 68 |
  | Lista de riesgo vs SQL independiente | 279 = 279, 0 diferencias en ids y días |
  | Cumpleaños | 15 |
  | CSV | `text/csv; charset=utf-8`, `attachment`, `no-store`, con BOM |
  | Recálculo | Se alteró a mano la caché de un cliente; la siguiente sincronización la corrigió (1 cliente actualizado) |

## Conceptos que aparecen

- **Server Components**: las páginas se ejecutan en el servidor, leen la base y mandan HTML. El
  navegador nunca recibe datos que la página no muestra.
- **`searchParams` y `params`**: en esta versión de Next son promesas (`await searchParams`).
- **`ILIKE`**: `LIKE` sin distinguir mayúsculas. `%` y `_` son comodines, por eso se escapan.
- **Subconsulta correlacionada**: una subconsulta que usa una columna de la consulta de afuera
  (`"clients"."id"`). Si el nombre no lleva tabla, Postgres lo busca primero en la tabla de adentro.
- **Inyección de fórmulas en CSV**: Excel ejecuta celdas que empiezan con `=`, `+`, `-` o `@`.
