import { describe, expect, it } from "vitest";
import { generarToken, hashToken } from "./tokens";

describe("tokens", () => {
  it("genera tokens distintos y largos", () => {
    const a = generarToken();
    expect(a.length).toBeGreaterThanOrEqual(43); // 32 bytes en base64url
    expect(generarToken()).not.toBe(a);
  });

  it("el hash es SHA-256 hex de 64 caracteres, estable y no revela el token", () => {
    const token = generarToken();
    const hash = hashToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });
});
