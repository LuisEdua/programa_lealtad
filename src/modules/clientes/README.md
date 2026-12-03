# Módulo clientes

Lecturas de clientes desde la base: resumen, búsqueda, ficha, listas de riesgo y cumpleaños.

Cumpleaños se puede pedir para cualquier ventana (`listarCumpleanos(ventana)`). Por defecto es la del PDF
(`VENTANA_DEL_CORTE`, 30 abr – 7 may 2026), que usa la API de validación. El panel muestra además
`ventanaProximoMes()`: de hoy a la misma fecha del mes siguiente.
También pagina en SQL (`LIMIT/OFFSET` + `COUNT`): `listarClientes` (lista de Clientes y ranking de
Inicio) y `paginaDatosClientes` (todos los datos, para `GET /api/panel/clientes` y la respuesta de la
sync, con formato en `api-clientes.ts`).

Las usan el panel (fase 6) y los endpoints de validación (fase 8), así que ambos dan exactamente
los mismos números. Explicación en `docs/fases/06_panel.md`.
