# Módulo `validacion`

Endpoints que el evaluador consulta para revisar los cálculos (sección 6 del PDF).

| Archivo | Qué hace |
|---|---|
| `api.ts` | `conTokenApi` (exige `Authorization: Bearer <token>` → 401), `verificarTokenApi` (busca el hash, no revocado, y anota `last_used_at`), CORS, `responderOpciones` para el preflight. |
| `paginacion.ts` | Paginación **opcional**: sin `page`/`per_page` la lista va completa (PDF); con ellos, `{ data, meta }` como fakeapi.dev. |
| `formato.ts` | Convierte lo que devuelven las consultas del panel al formato exacto del PDF (`cliente_id`, `puntos_disponibles`, `gasto_12m` como número, …). |

Las rutas están en `src/app/api/fidelizacion/`. Los datos salen de `src/modules/clientes/consultas.ts`,
el mismo código que usa el panel.
