import { describe, expect, it } from "vitest";
import { secretosIguales } from "./secretos";

describe("secretosIguales", () => {
  it("true solo si son idénticos", () => {
    expect(secretosIguales("Bearer abc", "Bearer abc")).toBe(true);
    expect(secretosIguales("Bearer abd", "Bearer abc")).toBe(false);
    expect(secretosIguales("", "Bearer abc")).toBe(false);
    expect(secretosIguales("Bearer abc ", "Bearer abc")).toBe(false);
  });
});
