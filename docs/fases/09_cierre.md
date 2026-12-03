# Fase 9 · Cierre

## Qué se hizo

- **`README.md`** en la raíz, con lo que pide la sección 2 del PDF:
  - cómo correrlo en local;
  - las variables de entorno;
  - las decisiones principales con su porqué;
  - **los dos diagramas**: arquitectura y modelo de datos, en Mermaid.
- **Diagramas**:
  - `docs/arquitectura.mmd` se actualizó a lo que de verdad se construyó: Neon, Vercel Blob, las cuatro familias de rutas y los módulos.
  - `docs/modelo_datos.mmd` es nuevo: las 17 tablas con sus relaciones.
  - Los dos se probaron con Mermaid 11 y se dibujan sin errores.
- **`docs/DESPLIEGUE.md`**: checklist paso a paso para publicar en Vercel y preparar el correo de entrega (usuarios por rol, cliente del portal activado, token de evaluación).
- **Limpieza**: se quitaron las carpetas vacías `src/modules/api` y `src/modules/canjes`, que eran de la fase 0.
- **Revisión de secretos**: ningún valor de `.env.local` aparece en el repositorio, en el historial de git ni en el JavaScript que recibe el navegador (`.next/static`). La contraseña de la cuenta de prueba tampoco está en el repositorio.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `README.md` | Puerta de entrada: qué es, cómo correrlo, variables, diagramas, decisiones, seguridad y pruebas. |
| `docs/arquitectura.mmd` | Diagrama de componentes, servicios y cómo se comunican. |
| `docs/modelo_datos.mmd` | Diagrama entidad-relación (tablas y relaciones). |
| `docs/DESPLIEGUE.md` | Checklist de despliegue y entrega. |
| `docs/DECISIONES.md` | Cuatro decisiones nuevas de la fase 9. |

## Cómo probarlo

```bash
npm test
```

```bash
npm run build
```

Para ver los diagramas, abre el `README.md` en GitHub, que dibuja Mermaid directamente, o pega cada `.mmd` en https://mermaid.live.

### Lo que ya se verificó

| Prueba | Resultado |
|---|---|
| `npm test` | 305 pruebas en verde (incluye la paginación opcional) |
| `npm run typecheck` / `npm run build` | Sin errores |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| Los dos diagramas en Mermaid 11 | Se dibujan sin errores |
| Enlaces del README y del checklist | Todos los archivos existen |
| Secretos de `.env.local` en `git grep`, `git log -p` y `.next/static` | 0 apariciones |
| `process.loadEnvFile` con la variable ya puesta | No la pisa, así que `DATABASE_URL=... npm run db:migrate` usa la URL de la línea de comandos |

## Conceptos que aparecen

- **Mermaid**: diagramas escritos como texto. GitHub los dibuja dentro del Markdown.
- **Diagrama entidad-relación**: `||--o{` se lee "uno a muchos"; `||--||`, "uno a uno"; `|o`, "puede ser null".
- **Variables por entorno en Vercel**: se guardan en el proyecto, no en el repositorio, y solo se aplican a los deploys hechos después de cambiarlas.
