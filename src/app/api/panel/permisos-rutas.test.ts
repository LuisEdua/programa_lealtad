/**
 * Matriz de permisos de las rutas del panel (fases 3, 4, 6, 7, 12 y paginación de clientes): cada rol inicial contra cada ruta.
 *
 * Se simula el usuario en sesión (sin base de datos). Para los roles que SÍ
 * tienen permiso se manda un cuerpo o un id inválido: la ruta responde 400/404
 * antes de tocar la base, lo que prueba que la guarda dejó pasar la petición.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsuarioActual } from "@/modules/permisos/acceso";
import { PERMISOS, ROLES_INICIALES, type Permiso } from "@/modules/permisos/catalogo";

const sesion = vi.hoisted(() => ({ usuario: null as UsuarioActual | null }));
vi.mock("@/modules/permisos/usuario-actual", () => ({ obtenerUsuarioActual: async () => sesion.usuario }));
// Página de clientes simulada: registra si se pidió con o sin montos.
const clientesApi = vi.hoisted(() => ({ verMontos: null as boolean | null }));
vi.mock("@/modules/clientes/api-clientes", () => ({
  PAGINA_INICIAL: { page: 1, perPage: 100 },
  clientesParaApi: async (_p: unknown, verMontos: boolean) => {
    clientesApi.verMontos = verMontos;
    return { data: [], meta: { total: 0, page: 1, per_page: 100, total_pages: 0, has_more: false } };
  },
}));

const usuarios = await import("./usuarios/route");
const usuario = await import("./usuarios/[id]/route");
const restablecer = await import("./usuarios/[id]/restablecer/route");
const roles = await import("./roles/route");
const rol = await import("./roles/[id]/route");
const tokens = await import("./tokens/route");
const token = await import("./tokens/[id]/route");
const sync = await import("./sync/route");
const reportes = await import("./reportes/[reporte]/route");
const recompensas = await import("./recompensas/route");
const recompensa = await import("./recompensas/[id]/route");
const foto = await import("./recompensas/[id]/foto/route");
const entregar = await import("./canjes/[id]/entregar/route");
const cancelar = await import("./canjes/[id]/cancelar/route");
const aplicar = await import("./cupones/aplicar/route");
const acceso = await import("./clientes/[id]/acceso/route");
const listaClientes = await import("./clientes/route");
const regalo = await import("./cupones/regalo/route");
const importar = await import("./recompensas/importar/route");

type Llamada = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const RUTAS: { nombre: string; permiso: Permiso; metodo: string; llamar: Llamada }[] = [
  { nombre: "POST /usuarios", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "POST", llamar: usuarios.POST },
  { nombre: "PATCH /usuarios/:id", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "PATCH", llamar: usuario.PATCH },
  { nombre: "POST /usuarios/:id/restablecer", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "POST", llamar: restablecer.POST },
  { nombre: "POST /roles", permiso: PERMISOS.GESTIONAR_ROLES, metodo: "POST", llamar: roles.POST },
  { nombre: "PUT /roles/:id", permiso: PERMISOS.GESTIONAR_ROLES, metodo: "PUT", llamar: rol.PUT },
  { nombre: "POST /tokens", permiso: PERMISOS.GESTIONAR_TOKENS, metodo: "POST", llamar: tokens.POST },
  { nombre: "DELETE /tokens/:id", permiso: PERMISOS.GESTIONAR_TOKENS, metodo: "DELETE", llamar: token.DELETE },
  // Fase 7
  { nombre: "POST /recompensas", permiso: PERMISOS.GESTIONAR_CATALOGO, metodo: "POST", llamar: recompensas.POST },
  { nombre: "PUT /recompensas/:id", permiso: PERMISOS.GESTIONAR_CATALOGO, metodo: "PUT", llamar: recompensa.PUT },
  { nombre: "POST /recompensas/:id/foto", permiso: PERMISOS.GESTIONAR_CATALOGO, metodo: "POST", llamar: foto.POST },
  { nombre: "POST /canjes/:id/entregar", permiso: PERMISOS.GESTIONAR_CANJES, metodo: "POST", llamar: entregar.POST },
  { nombre: "POST /canjes/:id/cancelar", permiso: PERMISOS.GESTIONAR_CANJES, metodo: "POST", llamar: cancelar.POST },
  { nombre: "POST /cupones/aplicar", permiso: PERMISOS.GESTIONAR_CANJES, metodo: "POST", llamar: aplicar.POST },
  { nombre: "POST /clientes/:id/acceso", permiso: PERMISOS.GESTIONAR_ACCESO_PORTAL, metodo: "POST", llamar: acceso.POST },
  // Fase 12
  { nombre: "POST /cupones/regalo", permiso: PERMISOS.ENVIAR_CUPONES, metodo: "POST", llamar: regalo.POST },
];

// Fase 12: la importación y el envío de regalos se simulan (no hay base ni fakeapi en las pruebas).
const fase12 = vi.hoisted(() => ({
  importar: async (): Promise<unknown> => ({ descargados: 0, nuevos: 0, yaExistian: 0, descartados: 0, requests: 0 }),
  regalosPedidos: [] as { origen: string; rewardId: number; lista: { id: number }[]; seleccion: number[] | null; enviarCorreo: boolean }[],
}));
vi.mock("@/lib/auditoria", () => ({ registrarAuditoria: async () => undefined }));
vi.mock("@/modules/recompensas/importar-productos", () => ({ importarProductos: () => fase12.importar() }));
vi.mock("@/modules/recompensas/regalos", () => ({
  ORIGENES_REGALO: ["riesgo", "cumpleanos"],
  enviarCuponesDeRegalo: async (d: (typeof fase12.regalosPedidos)[number]) => {
    fase12.regalosPedidos.push(d);
    return { recompensa: "X", enviados: 0, yaRecibieron: 0, fueraDeLista: 0, venceEl: null, correos: null };
  },
}));
vi.mock("@/modules/clientes/consultas", () => ({
  listarEnRiesgo: async () => [
    { id: 7, name: "A", email: "a@x.com" },
    { id: 8, name: "B", email: "b@x.com" },
  ],
  listarCumpleanos: async () => [{ id: 9, name: "C", email: "c@x.com" }],
  ventanaDeCumpleanos: () => ({ desde: "2026-12-03", hasta: "2027-01-03" }),
}));

// La sincronización no tiene cuerpo que validar; se prueba aparte con un ejecutor simulado.
vi.mock("@/modules/sync/ejecutar", () => ({
  ejecutarSincronizacion: async () => ({ id: 1, status: "success", requests: 0, duracionMs: 0, resumen: {} }),
}));

// Petición con cuerpo vacío (inválido) e id no numérico: nunca llega a la base.
const peticion = (metodo: string) =>
  new Request("http://localhost:3000/api/panel/x", {
    method: metodo,
    headers: { host: "localhost:3000", "content-type": "application/json" },
    body: metodo === "DELETE" ? undefined : "{}",
  });
const ctx = { params: Promise.resolve({ id: "no-es-numero" }) };

function usuarioDeRol(permisos: Permiso[]): UsuarioActual {
  return {
    id: 99,
    email: "x@ejemplo.com",
    name: "X",
    roleId: 1,
    roleName: "Rol",
    mustChangePassword: false,
    sessionId: "s",
    permisos: new Set(permisos),
  };
}

describe("POST /api/panel/sync (fase 4)", () => {
  it("401 sin sesión", async () => {
    sesion.usuario = null;
    expect((await sync.POST(peticion("POST"), ctx)).status).toBe(401);
  });

  for (const rolInicial of ROLES_INICIALES) {
    const puede = rolInicial.permisos.includes(PERMISOS.EJECUTAR_SINCRONIZACION);
    it(`${rolInicial.nombre} → ${puede ? "200" : "403"}`, async () => {
      sesion.usuario = usuarioDeRol(rolInicial.permisos);
      expect((await sync.POST(peticion("POST"), ctx)).status).toBe(puede ? 200 : 403);
    });
  }
});

describe("POST /api/panel/sync: respuesta con la página 1 de clientes", () => {
  it("trae clientes { data, meta } y respeta ver_montos", async () => {
    sesion.usuario = usuarioDeRol([PERMISOS.EJECUTAR_SINCRONIZACION]);
    const cuerpo = await (await sync.POST(peticion("POST"), ctx)).json();
    expect(cuerpo.clientes.meta.page).toBe(1);
    expect(clientesApi.verMontos).toBe(false);

    sesion.usuario = usuarioDeRol([PERMISOS.EJECUTAR_SINCRONIZACION, PERMISOS.VER_MONTOS]);
    await sync.POST(peticion("POST"), ctx);
    expect(clientesApi.verMontos).toBe(true);
  });
});

describe("GET /api/panel/clientes (paginada)", () => {
  const get = (q = "") => listaClientes.GET(new Request(`http://localhost:3000/api/panel/clientes${q}`), ctx);

  it("401 sin sesión", async () => {
    sesion.usuario = null;
    expect((await get()).status).toBe(401);
  });

  for (const rolInicial of ROLES_INICIALES) {
    const puede = rolInicial.permisos.includes(PERMISOS.BUSCAR_CLIENTE);
    it(`${rolInicial.nombre} → ${puede ? "200" : "403"}; gasto solo con ver_montos`, async () => {
      sesion.usuario = usuarioDeRol(rolInicial.permisos);
      const r = await get();
      expect(r.status).toBe(puede ? 200 : 403);
      if (puede) expect(clientesApi.verMontos).toBe(rolInicial.permisos.includes(PERMISOS.VER_MONTOS));
    });
  }

  it("page o per_page inválidos → 400", async () => {
    sesion.usuario = usuarioDeRol([PERMISOS.BUSCAR_CLIENTE]);
    expect((await get("?page=0")).status).toBe(400);
    expect((await get("?per_page=5000")).status).toBe(400);
  });
});

describe("GET /api/panel/reportes/:reporte (fase 6)", () => {
  const get = (reporte: string) =>
    reportes.GET(new Request(`http://localhost:3000/api/panel/reportes/${reporte}`), {
      params: Promise.resolve({ reporte }),
    });

  it("401 sin sesión", async () => {
    sesion.usuario = null;
    expect((await get("riesgo")).status).toBe(401);
  });

  // Un reporte inexistente responde 404 sin tocar la base: prueba que la guarda dejó pasar.
  for (const rolInicial of ROLES_INICIALES) {
    const puede = rolInicial.permisos.includes(PERMISOS.EXPORTAR_CSV);
    it(`${rolInicial.nombre} → ${puede ? "404 (pasa la guarda)" : "403"}`, async () => {
      sesion.usuario = usuarioDeRol(rolInicial.permisos);
      expect((await get("no-existe")).status).toBe(puede ? 404 : 403);
    });
  }

  it("con exportar_csv pero sin ver_listas: 403 en riesgo y cumpleaños", async () => {
    sesion.usuario = usuarioDeRol([PERMISOS.EXPORTAR_CSV, PERMISOS.BUSCAR_CLIENTE]);
    expect((await get("riesgo")).status).toBe(403);
    expect((await get("cumpleanos")).status).toBe(403);
  });

  it("con exportar_csv pero sin buscar_cliente: 403 en clientes", async () => {
    sesion.usuario = usuarioDeRol([PERMISOS.EXPORTAR_CSV, PERMISOS.VER_LISTAS]);
    expect((await get("clientes")).status).toBe(403);
  });
});

describe("rutas de las fases 3 y 7", () => {
  beforeEach(() => {
    sesion.usuario = null;
  });

  for (const ruta of RUTAS) {
    it(`${ruta.nombre}: 401 sin sesión`, async () => {
      expect((await ruta.llamar(peticion(ruta.metodo), ctx)).status).toBe(401);
    });

    for (const rolInicial of ROLES_INICIALES) {
      const puede = rolInicial.permisos.includes(ruta.permiso);
      it(`${ruta.nombre}: ${rolInicial.nombre} → ${puede ? "pasa la guarda" : "403"}`, async () => {
        sesion.usuario = usuarioDeRol(rolInicial.permisos);
        const { status } = await ruta.llamar(peticion(ruta.metodo), ctx);
        if (puede) expect([400, 404]).toContain(status);
        else expect(status).toBe(403);
      });
    }
  }
});

describe("POST /api/panel/clientes/:id/acceso: opción de correo", () => {
  const llamar = (cuerpo: string) =>
    acceso.POST(
      new Request("http://localhost:3000/api/panel/clientes/5/acceso", {
        method: "POST",
        headers: { host: "localhost:3000", "content-type": "application/json" },
        body: cuerpo,
      }),
      { params: Promise.resolve({ id: "5" }) },
    );

  // Un cuerpo inválido se rechaza ANTES de generar la contraseña (sin tocar la base).
  for (const cuerpo of ['{"enviarCorreo":"si"}', '{"otro":true}', "{roto"]) {
    it(`cuerpo ${cuerpo} → 400`, async () => {
      sesion.usuario = usuarioDeRol([PERMISOS.GESTIONAR_ACCESO_PORTAL]);
      expect((await llamar(cuerpo)).status).toBe(400);
    });
  }
});

describe("POST /api/panel/recompensas/importar (fase 12)", () => {
  it("401 sin sesión", async () => {
    sesion.usuario = null;
    expect((await importar.POST(peticion("POST"), ctx)).status).toBe(401);
  });

  for (const rolInicial of ROLES_INICIALES) {
    const puede = rolInicial.permisos.includes(PERMISOS.GESTIONAR_CATALOGO);
    it(`${rolInicial.nombre} → ${puede ? "200" : "403"}`, async () => {
      sesion.usuario = usuarioDeRol(rolInicial.permisos);
      expect((await importar.POST(peticion("POST"), ctx)).status).toBe(puede ? 200 : 403);
    });
  }

  it("si fakeapi.dev falla responde 502 con el motivo (sin la API key)", async () => {
    const { ErrorFuente } = await import("@/modules/sync/cliente-fakeapi");
    fase12.importar = async () => {
      throw new ErrorFuente("fakeapi.dev respondió 401 en /products");
    };
    sesion.usuario = usuarioDeRol([PERMISOS.GESTIONAR_CATALOGO]);
    const r = await importar.POST(peticion("POST"), ctx);
    expect(r.status).toBe(502);
    expect((await r.json()).error).toContain("401");
  });
});

describe("POST /api/panel/cupones/regalo: la lista la arma el servidor (fase 12)", () => {
  const conCuerpo = (cuerpo: unknown) =>
    new Request("http://localhost:3000/api/panel/cupones/regalo", {
      method: "POST",
      headers: { host: "localhost:3000", "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
    });

  beforeEach(() => {
    fase12.regalosPedidos = [];
    sesion.usuario = usuarioDeRol([PERMISOS.ENVIAR_CUPONES]);
  });

  it("a todos: la lista es la de listarEnRiesgo, sin selección y sin correo por defecto", async () => {
    const r = await regalo.POST(conCuerpo({ lista: "riesgo", rewardId: 3, destinatarios: "todos" }), ctx);
    expect(r.status).toBe(200);
    const pedido = fase12.regalosPedidos[0]!;
    expect(pedido.lista.map((c) => c.id)).toEqual([7, 8]);
    expect(pedido.seleccion).toBeNull();
    expect(pedido.enviarCorreo).toBe(false);
  });

  it("seleccionados y con correo: la selección viaja aparte de la lista del servidor", async () => {
    const cuerpo = { lista: "cumpleanos", vista: "corte", rewardId: 3, destinatarios: [9, 777], enviarCorreo: true };
    await regalo.POST(conCuerpo(cuerpo), ctx);
    const pedido = fase12.regalosPedidos[0]!;
    expect(pedido.lista.map((c) => c.id)).toEqual([9]); // la lista sigue siendo la del servidor
    expect(pedido.seleccion).toEqual([9, 777]); // planearRegalos ignora el 777
    expect(pedido.enviarCorreo).toBe(true);
  });

  it("400 con campos de más, lista desconocida, sin destinatarios o selección vacía", async () => {
    for (const cuerpo of [
      { lista: "riesgo", rewardId: 3, destinatarios: "todos", clientIds: [1] },
      { lista: "todos", rewardId: 3, destinatarios: "todos" },
      { lista: "riesgo", rewardId: 3 },
      { lista: "riesgo", rewardId: 3, destinatarios: [] },
      { lista: "riesgo", rewardId: 3, destinatarios: [0] },
    ]) {
      expect((await regalo.POST(conCuerpo(cuerpo), ctx)).status).toBe(400);
    }
    expect(fase12.regalosPedidos).toHaveLength(0);
  });
});
