# Fase 3 · Usuarios, roles y permisos

## Qué se hizo

- **Usuarios internos**: crear (con contraseña temporal mostrada una vez), editar nombre/correo/rol,
  activar/desactivar y restablecer contraseña.
- **Roles editables**: crear roles y marcar qué permisos del catálogo fijo tiene cada uno.
- **Reglas de la sección 3**:
  - No se puede desactivar (ni quitarle el rol) al **último administrador activo**.
  - No se puede quitar "Gestionar roles y permisos" al **último rol que lo tenga**.
  - Extra: nadie puede desactivar su propia cuenta; los roles iniciales no se renombran.
- **Tokens de API**: generar (se muestran una sola vez, se guarda su SHA-256) y revocar.
- **Menú del panel** que muestra solo las opciones permitidas, y **pantallas** de Usuarios, Roles y
  Tokens, cada una protegida con `requerirPermiso` (403 si falta).
- **Bitácora**: `crear_usuario`, `editar_usuario`, `restablecer_contrasena`, `crear_rol`, `editar_rol`,
  `generar_token_api`, `revocar_token_api`.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/permisos/reglas.ts` | Las dos reglas como funciones puras: reciben conteos y devuelven el error o `null`. |
| `src/modules/permisos/usuarios.ts` | Listar, crear, editar y restablecer usuarios. La edición corre en una transacción con `FOR UPDATE`. |
| `src/modules/permisos/roles.ts` | Listar, crear y editar roles con sus permisos. También en transacción con `FOR UPDATE`. |
| `src/modules/permisos/tokens-api.ts` | Listar (sin hashes), generar y revocar tokens. |
| `src/lib/http.ts` | `ErrorDeNegocio` (error con código HTTP), `leerCuerpo` (Zod → 400), `leerId` y `respuestaDeError`. |
| `src/lib/cliente-api.ts` | Función para que los componentes del navegador llamen a `/api/*` y reciban `{ ok, datos }` o `{ ok, error }`. |
| `src/components/secreto-una-vez.tsx` | Caja que muestra una contraseña temporal o un token con botón de copiar. |
| `src/app/api/panel/usuarios/**` | `POST` crear, `PATCH /:id` editar, `POST /:id/restablecer`. Permiso `gestionar_usuarios`. |
| `src/app/api/panel/roles/**` | `POST` crear, `PUT /:id` editar. Permiso `gestionar_roles`. |
| `src/app/api/panel/tokens/**` | `POST` generar, `DELETE /:id` revocar. Permiso `gestionar_tokens`. |
| `src/app/panel/{usuarios,roles,tokens}/` | Las pantallas: `page.tsx` (servidor, lee la base y revisa el permiso) y `gestion.tsx` (navegador, formularios). |
| `src/app/panel/layout.tsx` | Menú filtrado por permisos. |
| `src/app/api/panel/permisos-rutas.test.ts` | Matriz: 7 rutas × (sin sesión + 3 roles). |
| `src/modules/permisos/reglas.test.ts` | Casos de las dos reglas. |
| `src/app/globals.css` | Estilos de tablas, formularios y menú (el menú baja de línea en pantallas angostas). |

## Cómo funcionan las reglas sin "condiciones de carrera"

Ejemplo: hay 2 administradores y cada uno intenta desactivar al otro **al mismo tiempo**. Si cada
petición cuenta "hay 2, puedo quitar 1" antes de que la otra guarde, ambas pasan y quedan 0.

Por eso `editarUsuario` hace todo dentro de una transacción que primero ejecuta:

```sql
SELECT id FROM roles WHERE name = 'Administrador' FOR UPDATE;
```

`FOR UPDATE` bloquea esa fila hasta que la transacción termina. La segunda petición espera en esa
línea; cuando continúa, la primera ya guardó, cuenta "hay 1" y la regla la rechaza. `editarRol` hace
lo mismo con la fila del permiso `gestionar_roles`.

## Cómo probarlo

```bash
npm test
```

Con `npm run dev` y sesión de Administrador:

1. **Usuarios** → crear uno con rol Gerente. Aparece la contraseña temporal una sola vez.
2. Entrar con ese usuario en otra ventana privada: pide cambiar la contraseña; después el menú solo
   muestra "Inicio", y `/panel/usuarios` responde 403.
3. **Roles** → intentar quitar "Gestionar roles y permisos" al Administrador: aparece el error de la
   regla.
4. **Tokens de API** → generar uno, copiarlo y revocarlo.

Probar un 403 con `curl` (con la cookie de un Gerente en `cookies.txt`):

```bash
curl -i -b cookies.txt -X POST http://localhost:3000/api/panel/tokens -H "Content-Type: application/json" -d '{"name":"x"}'
```

### Lo que ya se verificó

- **85 pruebas en verde**, `typecheck` y `build` sin errores.
- **Contra Neon** (con `npm run dev` y `curl`), usando solo cuentas de prueba:

  | Prueba | Resultado |
  |---|---|
  | Crear usuario | 201 con la contraseña temporal; correo duplicado 409; rol inexistente 400; correo inválido 400 |
  | Usuario nuevo antes de cambiar su contraseña | Toda la API responde 403 "Debes cambiar tu contraseña" |
  | Gerente y Atención a clientes contra las 6 rutas de esta fase | 403 en todas |
  | Gerente y Atención a clientes en `/panel/usuarios`, `/roles`, `/tokens` | 403 con la página "Sin permiso"; el menú solo muestra "Inicio" |
  | Administrador | Las 3 pantallas 200; el menú muestra las 4 opciones |
  | Crear rol / nombre repetido / permiso que no existe en el catálogo | 201 / 409 / 400 |
  | Renombrar "Administrador" | 409 |
  | Quitar "Gestionar roles" al único rol que lo tiene | 409 |
  | Quitárselo a un rol cuando otro también lo tiene | 200 |
  | Cambiar el rol de un usuario con sesión abierta | Sus permisos cambian en la siguiente petición, sin volver a entrar |
  | Desactivarse a sí mismo | 409 |
  | Desactivar a un usuario | Su sesión abierta pasa a 401 y su contraseña correcta ya no entra |
  | Restablecer contraseña | Nueva temporal; sus sesiones se cierran y la contraseña anterior deja de servir |
  | Token de API | Empieza con `leal_`; no aparece en la página; en la base solo está su SHA-256; revocar dos veces da 200; id inexistente 404 |
  | `audit_log` | Registra crear/editar usuario, restablecer, crear/editar rol, generar/revocar token |

- La regla del **último administrador** está cubierta por pruebas unitarias, pero no se probó contra
  Neon: hay dos administradores reales activos y no se tocó la cuenta del candidato para reducirlos a
  uno. Se prueba a mano con una base de desarrollo que tenga un solo administrador: intentar
  desactivarlo responde 409.

## Conceptos que aparecen

- **Transacción**: varias consultas que se guardan todas o ninguna (`BEGIN ... COMMIT`).
- **`SELECT ... FOR UPDATE`**: bloquea filas hasta que termina la transacción; otra transacción que
  pida la misma fila espera. Sirve como "candado" para revisar una regla y aplicar el cambio sin que
  nadie se meta en medio.
- **Error de negocio vs error inesperado**: los de negocio (409, 400, 404) muestran su mensaje al
  usuario; los inesperados responden 500 sin detalles y quedan en los logs.
- **Permisos leídos en cada petición**: si el administrador cambia el rol de alguien, el cambio aplica
  en su siguiente clic, sin volver a iniciar sesión.
- **Mostrar una sola vez**: el servidor nunca guarda la contraseña temporal ni el token, solo su hash.
  Si se pierde, se genera otro.
