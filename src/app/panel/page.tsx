import Link from "next/link";
import { entero } from "@/lib/formato";
import { listarClientes, obtenerResumen } from "@/modules/clientes/consultas";
import { DESCRIPCION_PERMISOS, PERMISOS } from "@/modules/permisos/catalogo";
import { requerirUsuario } from "@/modules/permisos/guardas";
import { NIVELES } from "@/modules/puntos/reglas";

const TOP = 10; // el "top 10 por puntos" del PDF

// Inicio del panel: el resumen (clientes por nivel y los 10 con más puntos) si el usuario
// tiene "ver_resumen"; si no, solo su nombre y sus permisos.
export default async function InicioPanel() {
  const usuario = await requerirUsuario();
  const puedeVerResumen = usuario.permisos.has(PERMISOS.VER_RESUMEN);
  const puedeVerCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);

  // Las consultas solo se ejecutan con el permiso: sin él, los datos ni siquiera se leen.
  const [resumen, ranking] = puedeVerResumen
    ? await Promise.all([
        obtenerResumen(),
        // Solo la primera "página" de 10: empate en puntos → menor id primero.
        listarClientes({ orden: "puntos", paginacion: { page: 1, perPage: TOP } }),
      ])
    : [null, null];

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Hola, {usuario.name}</h1>
          {resumen && <p className="sutil">Datos a la fecha de corte: 30 de abril de 2026.</p>}
        </div>
      </div>

      {resumen && ranking && (
        <>
          <div className="cifras">
            <div className="tarjeta cifra destacada">
              <span>Clientes</span>
              <strong>{entero(resumen.totalClientes)}</strong>
            </div>
            {NIVELES.map((nivel) => (
              <div key={nivel} className={`tarjeta cifra cifra-${nivel}`}>
                <span className={`nivel nivel-${nivel}`}>{nivel}</span>
                <strong>{entero(resumen.porNivel[nivel])}</strong>
                <small>
                  {resumen.totalClientes > 0
                    ? `${Math.round((resumen.porNivel[nivel] / resumen.totalClientes) * 100)}% de los clientes`
                    : "—"}
                </small>
              </div>
            ))}
          </div>

          <h2>Top 10 por puntos</h2>
          <div className="tabla">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Cliente</th>
                  <th>Nivel</th>
                  <th className="numero">Puntos</th>
                </tr>
              </thead>
              <tbody>
                {ranking.filas.map((c, i) => {
                  const lugar = i + 1;
                  return (
                    <tr key={c.id}>
                      <td>
                        <span className={lugar <= 3 ? `lugar lugar-${lugar}` : "lugar"}>{lugar}</span>
                      </td>
                      <td>{puedeVerCliente ? <Link href={`/panel/clientes/${c.id}`}>{c.name}</Link> : c.name}</td>
                      <td>
                        <span className={`nivel nivel-${c.level}`}>{c.level}</span>
                      </td>
                      <td className="numero">{entero(c.points)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <details className="tarjeta">
        <summary>
          Tu rol es <strong>{usuario.roleName}</strong>. Ver tus permisos
        </summary>
        <ul>
          {[...usuario.permisos].map((p) => (
            <li key={p}>{DESCRIPCION_PERMISOS[p]}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
