-- Los permisos pasan a ser solo la lista fija del código (src/modules/permisos/catalogo.ts).
-- role_permissions guarda el NOMBRE del permiso en vez del id de la tabla "permissions".
-- Escrita a mano (drizzle-kit generaba DROP + ADD y se perdían las asignaciones):
-- primero se copia el nombre, luego se quita lo viejo. Todo corre en una transacción.

-- 1. Columna nueva con el nombre del permiso de cada asignación.
ALTER TABLE "role_permissions" ADD COLUMN "permission" varchar(50);--> statement-breakpoint
UPDATE "role_permissions" rp SET "permission" = p."name" FROM "permissions" p WHERE p."id" = rp."permission_id";--> statement-breakpoint
ALTER TABLE "role_permissions" ALTER COLUMN "permission" SET NOT NULL;--> statement-breakpoint

-- 2. Llave primaria nueva (rol, nombre del permiso).
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_role_id_permission_id_pk";--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_permission_pk" PRIMARY KEY("role_id","permission");--> statement-breakpoint

-- 3. Fuera la columna vieja (con su llave foránea) y la tabla de permisos.
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_permission_id_permissions_id_fk";--> statement-breakpoint
ALTER TABLE "role_permissions" DROP COLUMN "permission_id";--> statement-breakpoint
DROP TABLE "permissions";
