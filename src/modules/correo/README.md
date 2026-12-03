# Módulo `correo`

Envío de correos con **Brevo**. Hoy se usa para entregar contraseñas temporales.

| Archivo | Para qué sirve |
|---|---|
| `brevo.ts` | `enviarCorreo()`: un `fetch` a la API de Brevo. Nunca lanza: devuelve `{ enviado }` o `{ enviado: false, motivo }`. `correoConfigurado()` dice si están las variables. |
| `plantillas.ts` | Asunto, HTML y texto de cada correo. Escapa todo dato externo (`escaparHtml`). |
| `entregar.ts` | `entregarContrasena()`: la regla de **un solo camino**. Si el correo salió, la contraseña no vuelve en la respuesta; si no, vuelve para mostrarse una vez. |

Variables: `BREVO_API_KEY`, `CORREO_REMITENTE` (remitente verificado en Brevo) y, opcional,
`CORREO_REMITENTE_NOMBRE`. Sin las dos primeras, el sistema funciona igual, solo que sin correos.
