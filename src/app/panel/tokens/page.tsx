import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarTokens } from "@/modules/permisos/tokens-api";
import { GestionTokens } from "./gestion";

export default async function PaginaTokens() {
  await requerirPermiso(PERMISOS.GESTIONAR_TOKENS);
  const tokens = await listarTokens();

  return (
    <>
      <h1>Tokens de API</h1>
      <p>
        Sirven para consumir <code>/api/fidelizacion/*</code> con el header{" "}
        <code>Authorization: Bearer &lt;token&gt;</code>. Solo se guarda su hash.
      </p>
      <GestionTokens
        tokens={tokens.map((t) => ({
          ...t,
          createdAt: t.createdAt.toISOString(),
          lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
          revokedAt: t.revokedAt?.toISOString() ?? null,
        }))}
      />
    </>
  );
}
