import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

// Estado de la base simulada: solo lo que usa el módulo.
const base = vi.hoisted(() => ({
  usuarios: [] as { id: number; email: string }[],
  hayRolAdmin: true,
  auditoria: [] as unknown[],
  borrados: 0,
  conflicto: false, // simula que otra instancia insertó el mismo correo
}));
const envio = vi.hoisted(() => ({ configurado: true, resultado: { enviado: true } as { enviado: boolean; motivo?: string }, correos: [] as { para: { email: string }; texto: string }[] }));
vi.mock("@/modules/correo/brevo", () => ({
  correoConfigurado: () => envio.configurado,
  enviarCorreo: async (c: { para: { email: string }; texto: string }) => {
    envio.correos.push(c);
    return envio.resultado;
  },
}));

const { asegurarAdminInicial, leerConfigAdminInicial } = await import("./admin-inicial");
// Se pasa como parámetro a asegurarAdminInicial; las tablas se distinguen por identidad.
const dbFalsa = {
  select: () => ({
    from: (tabla: unknown) => ({
      where: async () => (tabla === schema.roles ? (base.hayRolAdmin ? [{ id: 1 }] : []) : base.usuarios.slice(0, 1)),
    }),
  }),
  insert: (tabla: unknown) => ({
    values: (v: unknown) => {
      if (tabla === schema.auditLog) {
        base.auditoria.push(...(v as unknown[]));
        return Promise.resolve();
      }
      return {
        onConflictDoNothing: () => ({
          returning: async () => {
            if (base.conflicto) return [];
            base.usuarios.push({ id: 7, email: (v as { email: string }).email });
            return [{ id: 7 }];
          },
        }),
      };
    },
  }),
  delete: () => ({
    where: async () => {
      base.borrados++;
      base.usuarios = [];
    },
  }),
} as unknown as Parameters<typeof asegurarAdminInicial>[0];


describe("leerConfigAdminInicial", () => {
  it("sin variables → null; con ambas → normalizado; mal escritas → invalido", () => {
    expect(leerConfigAdminInicial({})).toBeNull();
    expect(leerConfigAdminInicial({ ADMIN_INICIAL_EMAIL: " Luis@Ejemplo.com ", ADMIN_INICIAL_NOMBRE: "Luis Farrera" })).toEqual({
      email: "luis@ejemplo.com",
      nombre: "Luis Farrera",
    });
    expect(leerConfigAdminInicial({ ADMIN_INICIAL_EMAIL: "no-es-correo", ADMIN_INICIAL_NOMBRE: "Luis" })).toBe("invalido");
    expect(leerConfigAdminInicial({ ADMIN_INICIAL_EMAIL: "luis@ejemplo.com" })).toBe("invalido");
  });
});

describe("asegurarAdminInicial", () => {
  let salida: ReturnType<typeof vi.spyOn>[];
  beforeEach(() => {
    Object.assign(base, { usuarios: [], hayRolAdmin: true, auditoria: [], borrados: 0, conflicto: false });
    Object.assign(envio, { configurado: true, resultado: { enviado: true }, correos: [] });
    vi.stubEnv("ADMIN_INICIAL_EMAIL", "luis@ejemplo.com");
    vi.stubEnv("ADMIN_INICIAL_NOMBRE", "Luis Farrera");
    vi.stubEnv("APP_URL", "https://lealtad.ejemplo.app");
    salida = (["log", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  const todoLoImpreso = () => salida.flatMap((s) => s.mock.calls.flat()).join(" ");

  it("crea el usuario, envía el correo con el enlace de APP_URL y no imprime la contraseña", async () => {
    expect(await asegurarAdminInicial(dbFalsa)).toBe("creado");
    expect(base.usuarios).toEqual([{ id: 7, email: "luis@ejemplo.com" }]);
    expect(envio.correos).toHaveLength(1);
    const correo = envio.correos[0]!;
    expect(correo.para.email).toBe("luis@ejemplo.com");
    expect(correo.texto).toContain("https://lealtad.ejemplo.app/login");
    const contrasena = /Contraseña temporal: (\S+)/.exec(correo.texto)![1]!;
    expect(todoLoImpreso()).not.toContain(contrasena);
    expect(base.auditoria).toHaveLength(2);
  });

  it("si ya existe, no hace nada", async () => {
    base.usuarios = [{ id: 3, email: "luis@ejemplo.com" }];
    expect(await asegurarAdminInicial(dbFalsa)).toBe("ya_existe");
    expect(envio.correos).toHaveLength(0);
  });

  it("sin variables no toca nada", async () => {
    vi.stubEnv("ADMIN_INICIAL_EMAIL", "");
    vi.stubEnv("ADMIN_INICIAL_NOMBRE", "");
    expect(await asegurarAdminInicial(dbFalsa)).toBe("sin_configurar");
  });

  it("sin Brevo no lo crea (no habría cómo entregar la contraseña)", async () => {
    envio.configurado = false;
    expect(await asegurarAdminInicial(dbFalsa)).toBe("sin_correo");
    expect(base.usuarios).toHaveLength(0);
  });

  it("sin el rol Administrador no lo crea", async () => {
    base.hayRolAdmin = false;
    expect(await asegurarAdminInicial(dbFalsa)).toBe("sin_rol");
    expect(base.usuarios).toHaveLength(0);
  });

  it("si el correo falla, borra el usuario recién creado para reintentar y no imprime la contraseña", async () => {
    envio.resultado = { enviado: false, motivo: "Brevo no respondió a tiempo" };
    expect(await asegurarAdminInicial(dbFalsa)).toBe("correo_fallido");
    expect(base.borrados).toBe(1);
    expect(base.usuarios).toHaveLength(0);
    expect(base.auditoria).toHaveLength(0);
    const contrasena = /Contraseña temporal: (\S+)/.exec(envio.correos[0]!.texto)![1]!;
    expect(todoLoImpreso()).not.toContain(contrasena);
  });

  it("si otra instancia lo creó al mismo tiempo, no envía un segundo correo", async () => {
    base.conflicto = true;
    expect(await asegurarAdminInicial(dbFalsa)).toBe("ya_existe");
    expect(envio.correos).toHaveLength(0);
  });
});
