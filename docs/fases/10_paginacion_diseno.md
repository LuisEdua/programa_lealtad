# Fase 10 · Paginación y diseño visual

Cambios pedidos después del cierre.

## Qué se hizo

- **Clientes** (`/panel/clientes`): muestra a **todos** los clientes, 25 por página, en orden alfabético. La búsqueda filtra sobre ellos y se conserva al cambiar de página (`?q=ma&pagina=2`). Ya no hay tope de 50.
- **Inicio** (`/panel`): muestra **solo el top 10 por puntos**, sin paginación. Los tres primeros lugares llevan medalla.
  (Primero se paginó el ranking completo; después se pidió volver a solo los 10 con más puntos.)
- **Después de cada sincronización:**
  - la respuesta de `POST /api/panel/sync` (y la del cron) trae `clientes: { data, meta }`, la página 1 con los puntos recién recalculados;
  - las demás páginas salen de la ruta nueva `GET /api/panel/clientes?page=N&per_page=M`;
  - en la pantalla **Sincronización** aparece la tabla "Clientes actualizados" con botones Anterior y Siguiente.
- **En riesgo** y **Cumpleaños** (`/panel/riesgo`, `/panel/cumpleanos`): 25 por página con `?pagina=N`. Los CSV siguen saliendo completos.
- **Cumpleaños del próximo mes**: la pantalla muestra por defecto a los que cumplen años **de hoy (hora de México) a la misma fecha del mes siguiente**, ambos días incluidos. Por ejemplo, del 2 de diciembre de 2026 al 2 de enero de 2027.
  - La pestaña **"Al corte del PDF"** (`?vista=corte`) conserva la regla de la sección 4: del 30 de abril al 7 de mayo de 2026 (15 clientes).
  - El CSV descarga la vista que se está viendo.
  - **La API de validación `/api/fidelizacion/cumpleanos` no cambia**: sigue con la regla del PDF, porque es la que revisa el evaluador. También siguen igual el indicador `cumpleanos_proximo` y la ficha del cliente.
- **Diseño visual nuevo** en panel, portal y login:
  - barra lateral oscura con el enlace activo resaltado;
  - tarjetas con sombra y franja de color por nivel;
  - tablas con encabezado fijo y resaltado al pasar el mouse;
  - controles de paginación;
  - login centrado en una tarjeta;
  - en pantallas angostas el menú pasa arriba.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/lib/paginacion.ts` | (Movido desde `modules/validacion`). `leerPaginacion` para APIs (`page`/`per_page`) y `numeroDePagina` para pantallas (`?pagina=`). También `crearMeta`, `desplazamiento` (OFFSET) y `paginar`. |
| `src/modules/clientes/consultas.ts` | `listarClientes` (búsqueda + orden por nombre o por puntos, paginado en SQL) y `paginaDatosClientes` (todos los datos, por id). `obtenerResumen` ya no trae el top 10. |
| `src/modules/clientes/api-clientes.ts` | `clientesParaApi`: formato JSON de cada cliente; el gasto solo con `ver_montos`. |
| `src/app/api/panel/clientes/route.ts` | `GET` paginado (permiso `buscar_cliente`). |
| `src/app/api/panel/sync/route.ts`, `src/app/api/cron/sync/route.ts` | Agregan la página 1 de clientes cuando la corrida termina bien. |
| `src/modules/puntos/reglas.ts` | `cumpleanosEnVentana(dob, desde, hasta)` (cumpleaños dentro de cualquier rango; `cumpleanosProximo` la usa con corte → corte + 7) y `sumarUnMes` (31 de enero → 28 o 29 de febrero). |
| `src/modules/clientes/consultas.ts` (cumpleaños) | `VENTANA_DEL_CORTE`, `ventanaProximoMes(hoy)`, `ventanaDeCumpleanos(vista)`; `listarCumpleanos(ventana)` usa la del corte si no se le pasa ninguna. |
| `src/app/panel/riesgo/page.tsx`, `src/app/panel/cumpleanos/page.tsx` | Listas paginadas en memoria con `paginar` (ya se calculan completas); Cumpleaños con las dos pestañas. |
| `src/app/api/panel/reportes/[reporte]/route.ts` | El CSV de cumpleaños respeta `?vista=corte`; el archivo se llama con las fechas de la ventana. |
| `src/components/paginacion.tsx` | Controles de paginación con enlaces (← Anterior, 1 … 4 5 6 … 40, Siguiente →). |
| `src/components/menu.tsx` | Menú con la opción actual resaltada (componente de navegador por `usePathname`). |
| `src/app/panel/sincronizacion/clientes-actualizados.tsx` | Tabla paginada de clientes después de sincronizar. |
| `src/app/globals.css` | Estilos nuevos, con los colores en variables de `:root`. |

## Formato de la respuesta

```
GET /api/panel/clientes?page=2&per_page=100
{
  "data": [
    { "cliente_id": 101, "nombre": "…", "correo": "…", "telefono": "…", "fecha_nacimiento": "1990-05-03",
      "nivel": "Plata", "puntos": 18544, "puntos_disponibles": 18544, "gasto_12m": 185442.86,
      "ultima_actividad": "2026-04-10", "en_riesgo": false, "dias_sin_actividad": 20, "cumpleanos_proximo": null },
    …
  ],
  "meta": { "total": 1000, "page": 2, "per_page": 100, "total_pages": 10, "has_more": true }
}
```

`POST /api/panel/sync` → `{ id, status, requests, duracionMs, resumen, clientes: { data, meta } }`.

## Cómo probarlo

```bash
npm test
```

Con `npm run dev`:

1. **Inicio**: la tabla muestra exactamente 10 clientes, sin controles de paginación.
2. **Clientes**: busca "ma" y pasa a la página 2. La búsqueda se mantiene.
3. **En riesgo**: 12 páginas (279 clientes). **Cumpleaños**: "Próximo mes" y "Al corte del PDF" (15).
4. **Sincronización → Sincronizar ahora**: al terminar aparece "Clientes actualizados" (1–100 de 1,000). "Siguiente →" carga 101–200.

### Lo que ya se verificó

- **326 pruebas en verde** (con riesgo y cumpleaños paginados), `typecheck` y `build` sin errores. Nuevas:
  - `crearMeta`, `desplazamiento` y `numeroDePagina`;
  - la matriz de permisos de `GET /api/panel/clientes` (Atención no recibe el gasto);
  - la sync del panel con y sin `ver_montos`;
  - el cron devolviendo la página de clientes;
  - `cumpleanosEnVentana` (extremos incluidos, cruce de año), `sumarUnMes` (fin de mes y bisiesto) y la lista del próximo mes.
- **Contra Neon:**

  | Prueba | Resultado |
  |---|---|
  | `GET /api/panel/clientes` sin parámetros | Página 1 de 100, `total_pages` 10 |
  | 4 páginas de 300 | 1,000 clientes distintos, ordenados por id |
  | Nivel, puntos, disponibles y gasto de los 1,000 contra SQL escrito aparte | 0 diferencias |
  | En riesgo / cumpleaños en esa lista | 279 / 15 |
  | Sincronizar desde la pantalla | Corrida de 76 requests en 22 s; tabla 1–100 de 1,000; "Siguiente" muestra 101–200 |
  | Clientes `?q=ma&pagina=2` | 26–50 de 255; los enlaces conservan `q` |
  | Ranking `?pagina=2` | Lugares 11–20 de 1,000 (ya no aplica: Inicio volvió a solo el top 10) |
  | Cumpleaños "Próximo mes" (2 dic 2026 – 2 ene 2027) | 84 clientes en 4 páginas, mismos ids y orden que una consulta SQL escrita aparte |
  | Cumpleaños "Al corte del PDF" | 15, igual a SQL y a la API de validación |
  | En riesgo, todas las páginas juntas | 279 en 12 páginas, igual a SQL; `?pagina=999` muestra el aviso vacío y `?pagina=abc` la página 1 |
  | CSV de cumpleaños (las dos vistas) y de riesgo | 84 / 15 / 279 filas; archivo `cumpleanos_2026-12-02_a_2027-01-02.csv` |
  | Consola del navegador | Sin errores |

## Permisos como lista en el código (corrección del 3 de diciembre)

Los permisos estaban en dos lugares: la lista de `src/modules/permisos/catalogo.ts` y una tabla
`permissions` que el seed llenaba con esa misma lista. Ahora **solo existe la lista del código**.

| Antes | Ahora |
|---|---|
| Tabla `permissions (id, name, description)` | No existe. Nombres y descripciones viven en `catalogo.ts`. |
| `role_permissions (role_id, permission_id → permissions.id)` | `role_permissions (role_id, permission)`, con `permission` = nombre, ej. `"ver_resumen"`. |
| El seed insertaba los permisos | El seed solo crea los roles iniciales y sus asignaciones. |
| Leer permisos de un usuario: JOIN con `permissions` | Lectura directa de `role_permissions`; se ignora cualquier nombre que ya no esté en la lista. |

| Archivo | Cambio |
|---|---|
| `src/db/schema.ts` | Sin `permissions`; `rolePermissions.permission` es `varchar(50)`. |
| `drizzle/0003_permisos_en_codigo.sql` | Migración escrita a mano: agrega la columna, copia el nombre desde `permissions`, cambia la llave primaria y solo al final borra la columna vieja y la tabla. drizzle-kit la generaba como "borrar y crear", y se habrían perdido las asignaciones. |
| `src/modules/permisos/roles.ts` | Crear y editar roles con nombres. La regla del último rol con `gestionar_roles` bloquea (`FOR UPDATE`) las filas de ese permiso en `role_permissions`. |
| `src/modules/permisos/usuario-actual.ts` | Lee los nombres sin JOIN. |
| `src/db/seed.ts` | Ya no inserta permisos. |

**¿Qué impide guardar un permiso inventado?** El esquema Zod de los roles solo acepta nombres de la lista
(`z.enum(TODOS_LOS_PERMISOS)`), así que la API responde 400. Si algún día se quita un permiso de la lista,
las filas viejas no dan acceso: al leer se filtran contra la lista.

**Verificado en Neon:**

- La migración se aplicó y la tabla `permissions` ya no existe.
- Los tres roles iniciales tienen exactamente los permisos de `catalogo.ts`: 12, 8 y 5.
- El rol de prueba conserva los de su última edición en la bitácora.
- Por HTTP:
  - editar un rol → 200;
  - un permiso inventado → 400;
  - quitar `gestionar_roles` al único rol que lo tiene → 409;
  - crear un rol con un permiso repetido lo guarda una sola vez;
  - el panel sigue leyendo los permisos del usuario.
- El seed se puede volver a correr sin cambios.

## Conceptos que aparecen

- **"Hoy" vs. el corte**: las reglas de puntos usan siempre la fecha fija del PDF (30 de abril de 2026) para que los números se puedan comprobar. La vista "Próximo mes" es operativa: usa la fecha real de México, así que su lista cambia cada día.
- **Un mes después**: se suma un mes de calendario; si el día no existe en el mes siguiente, se usa su último día (31 de enero → 28 de febrero). Un cumpleaños del 29 de febrero solo aparece cuando la ventana incluye un 29 de febrero real.

- **LIMIT / OFFSET**: "dame M filas saltándote las primeras (N−1)·M". Necesita un orden total (aquí, desempate por id) para que las páginas no se encimen.
- **COUNT aparte**: el total sale de otra consulta con el mismo filtro. Las dos corren en paralelo.
- **Paginación con enlaces vs. con JavaScript**: las pantallas de servidor usan enlaces (`?pagina=N`). La tabla de Sincronización usa `fetch` porque vive dentro de un componente de navegador que ya tiene la página 1.
