import { describe, expect, it } from "vitest";
import { calcularBloqueo, contarFallosSeguidos, DURACION_BLOQUEO_MS, MAX_FALLOS } from "./bloqueo";

const ahora = new Date("2026-04-30T12:00:00Z");
const haceMin = (m: number) => new Date(ahora.getTime() - m * 60_000);
const fallo = (m: number) => ({ succeeded: false, createdAt: haceMin(m) });
const exito = (m: number) => ({ succeeded: true, createdAt: haceMin(m) });

describe("bloqueo por intentos fallidos", () => {
  it("4 fallos no bloquean", () => {
    expect(calcularBloqueo([fallo(0), fallo(1), fallo(2), fallo(3)], ahora)).toBeNull();
  });

  it("5 fallos seguidos bloquean 15 minutos", () => {
    const intentos = [fallo(0), fallo(1), fallo(2), fallo(3), fallo(4)];
    expect(intentos).toHaveLength(MAX_FALLOS);
    expect(calcularBloqueo(intentos, ahora)).toEqual(new Date(ahora.getTime() + DURACION_BLOQUEO_MS));
  });

  it("un acceso exitoso reinicia la cuenta", () => {
    const intentos = [fallo(0), fallo(1), exito(2), fallo(3), fallo(4), fallo(5)];
    expect(contarFallosSeguidos(intentos, ahora)).toBe(2);
    expect(calcularBloqueo(intentos, ahora)).toBeNull();
  });

  it("los fallos de hace más de 15 minutos no cuentan", () => {
    const intentos = [fallo(0), fallo(1), fallo(16), fallo(17), fallo(18)];
    expect(contarFallosSeguidos(intentos, ahora)).toBe(2);
  });
});
