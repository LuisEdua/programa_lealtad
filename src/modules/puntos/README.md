# Módulo puntos

Motor de reglas de la sección 4. Fecha de corte fija: 2026-04-30. Explicación completa en
`docs/fases/05_motor_puntos.md`.

| Archivo | Qué hace |
|---|---|
| `fechas.ts` | Fecha de corte y conversión de fechas UTC a fecha local de México (UTC−6). |
| `moneda.ts` | Conversión a MXN con tipos de cambio fijos. |
| `reglas.ts` | **Funciones puras**: puntos, bono, gasto 12 meses, nivel, riesgo y cumpleaños. |
| `recalcular.ts` | Aplica las reglas a todos los clientes y guarda solo las diferencias (corre dentro de la sync). |
