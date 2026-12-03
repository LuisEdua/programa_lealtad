import Link from "next/link";

// Se muestra (con estado HTTP 403) cuando una página llama a forbidden().
export default function SinPermiso() {
  return (
    <main className="contenedor">
      <h1>403 · Sin permiso</h1>
      <p>Tu rol no tiene permiso para ver esta página.</p>
      <Link href="/panel">Volver al panel</Link>
    </main>
  );
}
