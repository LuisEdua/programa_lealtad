import { DESCRIPCION_PERMISOS } from "@/modules/permisos/catalogo";
import { requerirUsuario } from "@/modules/permisos/guardas";

// Inicio del panel (fase 2): muestra quién eres y qué puedes hacer.
// En la fase 6 aquí vivirá el resumen (clientes por nivel y top 10).
export default async function InicioPanel() {
  const usuario = await requerirUsuario();

  return (
    <>
      <h1>Hola, {usuario.name}</h1>
      <p>
        Tu rol es <strong>{usuario.roleName}</strong>. Estos son tus permisos:
      </p>
      <ul>
        {[...usuario.permisos].map((p) => (
          <li key={p}>{DESCRIPCION_PERMISOS[p]}</li>
        ))}
      </ul>
    </>
  );
}
