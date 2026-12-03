import { describe, expect, it } from "vitest";
import {
  correoAccesoPortal,
  correoContrasenaRestablecida,
  correoCuponRegalo,
  correoUsuarioNuevo,
  escaparHtml,
} from "./plantillas";

const datos = { nombre: "Ana", email: "ana@ejemplo.com", contrasena: "Abc123xyz", urlLogin: "https://app.ejemplo/login" };

describe("plantillas de correo", () => {
  it("escapa HTML", () => {
    expect(escaparHtml(`<b>"Ana" & 'Luis'</b>`)).toBe("&lt;b&gt;&quot;Ana&quot; &amp; &#39;Luis&#39;&lt;/b&gt;");
  });

  it("usuario nuevo: destinatario, enlace y contraseña en HTML y texto", () => {
    const c = correoUsuarioNuevo(datos);
    expect(c.para).toEqual({ email: "ana@ejemplo.com", nombre: "Ana" });
    expect(c.asunto).toContain("panel");
    for (const cuerpo of [c.html, c.texto]) {
      expect(cuerpo).toContain("Abc123xyz");
      expect(cuerpo).toContain("https://app.ejemplo/login");
    }
  });

  it("un nombre con HTML no se inyecta en el correo", () => {
    const c = correoUsuarioNuevo({ ...datos, nombre: '<img src=x onerror="alert(1)">' });
    expect(c.html).not.toContain("<img");
    expect(c.html).toContain("&lt;img");
  });

  it("portal: asunto distinto para acceso nuevo y restablecido", () => {
    expect(correoAccesoPortal({ ...datos, esNuevo: true }).asunto).toBe("Tu acceso al portal de puntos");
    expect(correoAccesoPortal({ ...datos, esNuevo: false }).asunto).toBe("Tu nueva contraseña del portal de puntos");
  });

  it("contraseña restablecida del panel: asunto propio, contraseña y enlace", () => {
    const c = correoContrasenaRestablecida(datos);
    expect(c.asunto).toBe("Tu nueva contraseña del panel del programa de lealtad");
    expect(c.texto).toContain("Abc123xyz");
    expect(c.texto).toContain("https://app.ejemplo/login");
  });

  it("cupón de regalo: código, descuento, vencimiento y enlace al portal; asunto según la lista", () => {
    const cupon = {
      nombre: "Ana",
      email: "ana@ejemplo.com",
      origen: "riesgo" as const,
      recompensa: "Regreso 15%",
      descuento: "15% de descuento",
      codigo: "LEAL-7Q4K-92XM",
      venceEl: "2027-01-02",
      urlPortal: "https://app.ejemplo/portal/login",
    };
    const c = correoCuponRegalo(cupon);
    expect(c.para).toEqual({ email: "ana@ejemplo.com", nombre: "Ana" });
    for (const cuerpo of [c.html, c.texto]) {
      for (const dato of ["LEAL-7Q4K-92XM", "15% de descuento", "2027-01-02", "https://app.ejemplo/portal/login"]) {
        expect(cuerpo).toContain(dato);
      }
    }
    expect(c.asunto).toContain("extrañamos");
    expect(correoCuponRegalo({ ...cupon, origen: "cumpleanos" }).asunto).toContain("cumpleaños");
    expect(correoCuponRegalo({ ...cupon, recompensa: "<script>x</script>" }).html).not.toContain("<script>");
  });
});
