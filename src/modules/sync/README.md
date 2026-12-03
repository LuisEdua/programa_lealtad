# Módulo sync

Sincronización con fakeapi.dev (`/users`, `/orders`, `/payments`). Explicación completa en
`docs/fases/04_sincronizacion.md`.

| Archivo | Qué hace |
|---|---|
| `cliente-fakeapi.ts` | Pide páginas con la API key, lee `X-RateLimit-*`, reintenta 429/5xx. |
| `normalizar.ts` | Valida y limpia los datos crudos (Zod) y cuenta lo descartado o corregido. |
| `guardar.ts` | Upserts idempotentes por lotes de 500. |
| `ejecutar.ts` | Orquesta una corrida y la registra en `sync_runs`. |
| `corridas.ts` | Lista las últimas corridas para la pantalla del panel. |

La API key (`FAKEAPI_KEY`) solo se usa aquí, en el servidor.
