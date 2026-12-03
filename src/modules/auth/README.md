# Módulo auth

Inicio y cierre de sesión del equipo interno y de los clientes del portal.

- Hash de contraseñas con bcryptjs.
- Sesiones propias: token aleatorio en cookie `httpOnly`; en la tabla `sessions` solo se guarda su hash.
- Expiración de sesión y bloqueo tras intentos fallidos (`login_attempts`).

Se implementa en la **fase 2**.
