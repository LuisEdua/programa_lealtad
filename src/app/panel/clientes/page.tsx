import Link from "next/link";
import { Paginacion } from "@/components/paginacion";
import { entero } from "@/lib/formato";
import { numeroDePagina } from "@/lib/paginacion";
import { listarClientes } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";

const POR_PAGINA = 25;

// Lista de clientes, paginada (?pagina=N) y con búsqueda por nombre, correo o id (?q=...).
// Es un formulario GET normal: la búsqueda y la página quedan en la URL y se resuelven en el servidor.
export default async function PaginaClientes({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; pagina?: string | string[] }>;
}) {
  const usuario = await requerirPermiso(PERMISOS.BUSCAR_CLIENTE);
  const { q, pagina } = await searchParams;
  const texto = typeof q === "string" ? q.trim() : "";
  const { filas, meta } = await listarClientes({
    texto,
    orden: "nombre",
    paginacion: { page: numeroDePagina(pagina), perPage: POR_PAGINA },
  });

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Clientes</h1>
          <p className="sutil">
            {texto ? `${entero(meta.total)} resultado(s) para “${texto}”` : `${entero(meta.total)} clientes en total`}
          </p>
        </div>
        {usuario.permisos.has(PERMISOS.EXPORTAR_CSV) && (
          <a className="boton secundario" href="/api/panel/reportes/clientes">
            Descargar todos (CSV)
          </a>
        )}
      </div>

      <form className="busqueda" action="/panel/clientes">
        <input name="q" defaultValue={texto} placeholder="Buscar por nombre, correo o número de cliente" maxLength={100} />
        <button type="submit">Buscar</button>
        {texto && (
          <Link className="boton secundario" href="/panel/clientes">
            Limpiar
          </Link>
        )}
      </form>

      {filas.length === 0 ? (
        <p className="vacio">{texto ? `No se encontró ningún cliente con “${texto}”.` : "No hay clientes en esta página."}</p>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Nivel</th>
                <th className="numero">Puntos</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((c) => (
                <tr key={c.id}>
                  <td className="sutil">{c.id}</td>
                  <td>
                    <Link href={`/panel/clientes/${c.id}`}>{c.name}</Link>
                  </td>
                  <td className="sutil">{c.email}</td>
                  <td>
                    <span className={`nivel nivel-${c.level}`}>{c.level}</span>
                  </td>
                  <td className="numero">{entero(c.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacion ruta="/panel/clientes" meta={meta} parametros={texto ? { q: texto } : {}} />
    </>
  );
}
