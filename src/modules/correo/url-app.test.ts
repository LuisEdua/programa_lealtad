import { afterEach, describe, expect, it, vi } from "vitest";
import { urlDeLaApp } from "./url-app";

describe("urlDeLaApp (APP_URL)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("usa APP_URL sin la diagonal final", () => {
    vi.stubEnv("APP_URL", "https://mi-app.vercel.app/");
    expect(urlDeLaApp()).toBe("https://mi-app.vercel.app");
  });

  it("acepta puerto", () => {
    vi.stubEnv("APP_URL", "http://localhost:3001");
    expect(urlDeLaApp()).toBe("http://localhost:3001");
  });

  it("sin APP_URL: localhost", () => {
    vi.stubEnv("APP_URL", "");
    expect(urlDeLaApp()).toBe("http://localhost:3000");
  });

  it.each(["mi-app.vercel.app", "https://mi-app.vercel.app/login", "javascript:alert(1)", "https://a b.com"])(
    "valor inválido %s: localhost y aviso",
    (valor) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubEnv("APP_URL", valor);
      expect(urlDeLaApp()).toBe("http://localhost:3000");
      expect(error).toHaveBeenCalled();
    },
  );
});
