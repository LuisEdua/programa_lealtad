# Módulo recompensas

Catálogo, canje y cupones (sección 5). Explicación en `docs/fases/07_portal_canjes.md` y, para regalos e importación, `docs/fases/12_cupones_regalo_y_productos.md`.

| Archivo | Qué hace |
|---|---|
| `reglas-canje.ts` | Reglas puras: validaciones del canje, cancelación, código y vencimiento del cupón. |
| `canje.ts` | Canjear, cancelar, entregar, aplicar cupón y vencer cupones, en transacciones con `FOR UPDATE`. |
| `catalogo.ts` | Alta y edición de recompensas, foto en Vercel Blob y catálogo para el portal. |
| `regalos.ts` | Cupones de regalo a las listas de riesgo y cumpleaños (a todos o seleccionados; excluye a quien recibió uno en el último mes), con correo opcional y log por cupón. |
| `importar-productos.ts` | Importa `/products` de fakeapi.dev como recompensas inactivas. |
