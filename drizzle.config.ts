import { defineConfig } from "drizzle-kit";

// drizzle-kit corre fuera de Next, así que cargamos .env.local nosotros.
// process.loadEnvFile es nativo de Node (no hace falta la librería dotenv).
try {
  process.loadEnvFile(".env.local");
} catch {
  // Si no existe el archivo, se usan las variables del sistema (por ejemplo en CI).
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts", // dónde están las tablas
  out: "./drizzle", // dónde se escriben las migraciones SQL
  // `generate` no se conecta a la base, así que puede correr sin DATABASE_URL.
  // `migrate` sí la necesita y falla con un error claro si está vacía.
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true, // pide confirmación antes de cambios destructivos
});
