import { describe, expect, it } from "vitest";
import { extraerBearer } from "./api";

describe("extraerBearer", () => {
  it.each([
    ["Bearer leal_abc", "leal_abc"],
    ["bearer leal_abc", "leal_abc"],
    ["Bearer   leal_abc  ", "leal_abc"],
    [null, null],
    ["", null],
    ["leal_abc", null],
    ["Basic dXNlcjpwYXNz", null],
    ["Bearer", null],
    ["Bearer a b", null],
  ])("%j → %j", (header, esperado) => {
    expect(extraerBearer(header)).toBe(esperado);
  });
});
