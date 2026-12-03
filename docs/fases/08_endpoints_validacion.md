# Fase 8 · Endpoints de validación

## Qué se hizo

Los tres endpoints de la sección 6 del PDF, para que el evaluador revise los cálculos desde fuera:

| Endpoint | Devuelve |
|---|---|
| `GET /api/fidelizacion/clientes/{id}` | `{ cliente_id, puntos, puntos_disponibles, nivel, gasto_12m, en_riesgo, dias_sin_actividad, movimientos: [{ fecha, tipo, referencia, puntos }] }` |
| `GET /api/fidelizacion/riesgo` | `[{ cliente_id, dias_sin_actividad }]`, completa (paginación opcional) |
| `GET /api/fidelizacion/cumpleanos` | `[{ cliente_id, fecha_cumpleanos }]`, completa (paginación opcional) |

- Todos exigen `Authorization: Bearer <token>` con un token generado en el panel (**Tokens de API**).
  Sin token, o con uno inventado o revocado → **401**.
- **CORS**: `Access-Control-Allow-Origin: *`, permiten el header `Authorization` y responden `OPTIONS`.
- No hay cálculo nuevo: se reutilizan las consultas del panel y solo se cambia el formato.
- **Paginación opcional** (agregada después): ver la sección de abajo.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/validacion/api.ts` | `extraerBearer`, `verificarTokenApi`, `conTokenApi` (el 401), `respuestaJson` (CORS + `no-store`) y `responderOpciones` (OPTIONS). |
| `src/modules/validacion/paginacion.ts` | `leerPaginacion` (lee y valida `page`/`per_page`), `paginar` y `listaPaginable`. |
| `src/modules/validacion/formato.ts` | Pasa los datos del panel al formato del PDF (`gasto12m: "184220.35"` → `gasto_12m: 184220.35`). |
| `src/app/api/fidelizacion/clientes/[id]/route.ts` | Detalle de un cliente. Id no numérico o inexistente → 404. |
| `src/app/api/fidelizacion/riesgo/route.ts` | Lista de clientes en riesgo. |
| `src/app/api/fidelizacion/cumpleanos/route.ts` | Lista de cumpleaños próximos. |
| `src/modules/clientes/consultas.ts` | (Fase 6) Las consultas que comparten panel y API. |

## Cómo funciona una petición

```
GET /api/fidelizacion/riesgo
Authorization: Bearer leal_...

conTokenApi
  1. extraerBearer("Bearer leal_...")      → "leal_..."   (si no viene bien → 401)
  2. SHA-256 del token → busca en api_tokens con revoked_at null   (si no está → 401)
  3. actualiza last_used_at
  4. corre el handler: listarEnRiesgo() → formatoRiesgo() → JSON con CORS
```

El navegador, antes del GET, manda un `OPTIONS` (preflight) preguntando si puede enviar el header
`Authorization` desde otro origen. Esa petición **nunca** trae el token, por eso `OPTIONS` responde
204 con los headers de CORS sin pedir nada.

**¿Por qué `*` es seguro aquí?** CORS abierto es peligroso cuando la API usa cookies: otra página
podría hacer peticiones con la sesión del usuario. Estos endpoints no leen cookies; solo el token que
el que llama pone a mano en el header. (Comprobado: la cookie del panel sola recibe 401.)

## Paginación opcional

El PDF pide las listas **completas, sin paginar**, y así siguen saliendo por defecto. Si la URL trae
`page` o `per_page`, la respuesta viene paginada con el mismo formato de fakeapi.dev:

```
GET /api/fidelizacion/riesgo?page=2&per_page=100
{ "data": [ ... 79 clientes ... ],
  "meta": { "total": 279, "page": 2, "per_page": 100, "total_pages": 3, "has_more": false } }
```

| Endpoint | Sin parámetros | Con `page` / `per_page` |
|---|---|---|
| `/riesgo`, `/cumpleanos` | Arreglo completo | `{ data, meta }` |
| `/clientes/{id}` | Todos los movimientos | `movimientos` = esa página, más `movimientos_meta` (los demás campos no cambian) |

- `page` empieza en 1; `per_page` por defecto 100, máximo 1000. Un valor que no sea entero positivo →
  **400** (después de revisar el token: sin token sigue siendo 401).
- Una página después de la última viene vacía con `has_more: false`, como en fakeapi.dev.
- Se pagina en memoria: las listas ya se calculan completas (1,000 clientes como mucho).
- `meta` va en el cuerpo y no en headers: con CORS, el navegador oculta los headers propios salvo que
  se declaren en `Access-Control-Expose-Headers`.

## Cómo probarlo

```bash
npm test
```

Con `npm run dev`: en el panel, **Tokens de API** → "Generar token" → copiar el token (se ve una sola
vez). Luego:

```bash
curl -i http://localhost:3000/api/fidelizacion/riesgo
```

```bash
curl -i -H "Authorization: Bearer PEGA_AQUI_EL_TOKEN" http://localhost:3000/api/fidelizacion/clientes/2
```

```bash
curl -i -X OPTIONS -H "Origin: https://otro.ejemplo" -H "Access-Control-Request-Headers: authorization" http://localhost:3000/api/fidelizacion/riesgo
```

El primero responde 401, el segundo el JSON del cliente y el tercero 204 con los headers de CORS.

### Lo que ya se verificó

- **305 pruebas en verde** (con la paginación), `typecheck` y `build` sin errores. Nuevas en esta fase: `extraerBearer`
  (minúsculas, espacios, otros esquemas), el formato exacto y las rutas con la base simulada (401 en
  4 variantes, CORS en 200/401/404/500, OPTIONS sin token, ids inválidos, error interno sin detalles,
  `last_used_at`).
- **Contra Neon** (servidor local + peticiones HTTP reales + SQL escrito aparte, 41 comprobaciones,
  0 fallas):

  | Prueba | Resultado |
  |---|---|
  | Token generado en el panel | 201; en la base solo el hash de 64 caracteres |
  | Sin token, token inventado, sin la palabra Bearer, esquema Basic | 401 con CORS y `WWW-Authenticate` en los tres endpoints |
  | Preflight `OPTIONS` | 204 con `Allow-Origin: *`, `Allow-Headers: Authorization`, `Allow-Methods: GET` |
  | `/riesgo` | 279 clientes, idéntico (ids, días y orden) a una consulta SQL independiente |
  | `/cumpleanos` | 15 clientes, idéntico a la consulta SQL |
  | Clientes 2 y 28 (con canjes), 303 (en riesgo), 3 (con reembolso) | Puntos, disponibles, nivel, gasto, días y movimientos iguales a la base; puntos = pago + reembolso + bono; disponibles = suma de todo |
  | Cliente sin actividad | `dias_sin_actividad: null`, `en_riesgo: false` |
  | Id `999999`, `abc`, `-1` | 404 con CORS |
  | `last_used_at` | Se actualizó al usar el token |
  | Solo la cookie del panel | 401 |
  | Token revocado desde el panel | 401 en los tres |
| Paginación: juntar todas las páginas (`per_page` 7, 100 y 1000) | Igual a la lista completa en `/riesgo` (279) y `/cumpleanos` (15); `meta` correcto |
| Paginación: `page=999`, `page=0`, `per_page=1001`, `page=x` | Vacía; 400; 400; 400 (con CORS) |
| Paginación de movimientos del cliente 2 (`page=2&per_page=5`) | Movimientos 6–10 de 12, los demás campos idénticos |

## Conceptos que aparecen

- **Bearer token**: "quien porte este token tiene acceso". Va en el header
  `Authorization: Bearer <token>`. En la base solo se guarda su SHA-256, como las sesiones.
- **CORS**: el navegador bloquea que una página lea respuestas de otro dominio, salvo que el servidor
  lo permita con `Access-Control-Allow-Origin`.
- **Preflight (`OPTIONS`)**: antes de una petición con headers especiales (como `Authorization`), el
  navegador pregunta si está permitida.
- **401 vs 404**: primero se comprueba quién eres (401); solo después se dice si el dato existe (404).
- **`Cache-Control: no-store`**: ningún navegador ni proxy guarda la respuesta.
