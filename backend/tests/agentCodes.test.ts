import { describe, it, expect } from "vitest";
import { candidateCodes, pickCode, validateCode } from "../src/agentCodes";

const first = (name: string, n = 3) => [...candidateCodes(name, () => 0.5)].slice(0, n);

describe("candidate codes", () => {
  it("starts from the first name, then adds a number", () => {
    expect(first("Ada Obi")).toEqual(["ada", "ada2", "ada3"]);
  });
  it("drops accents, symbols and leading digits", () => {
    expect(first("Chíñedu Okoro")[0]).toBe("chinedu");
    expect(first("  O'Neil  ")[0]).toBe("oneil");
    expect(first("007 Bayo")[0]).toBe("agent"); // the first word is all digits, so there is nothing to use
  });
  it("pads a name that is too short to be a code", () => {
    expect(first("Jo")[0]).toBe("joagent");
    expect(first("!!!")[0]).toBe("agent");
  });
  it("keeps every candidate a valid code, however long the name", () => {
    for (const name of ["Ada", "Jo", "Bartholomew-Alexander the Third", "Émile", "李", "x"]) {
      for (const c of [...candidateCodes(name, () => 0.99)]) expect(validateCode(c).ok, `${name} -> ${c}`).toBe(true);
    }
  });
});

describe("pickCode", () => {
  it("takes the plain first name when it is free", async () => {
    expect(await pickCode("Ada Obi", async () => false)).toBe("ada");
  });
  it("skips codes that are taken, so a second Ada becomes ada2", async () => {
    expect(await pickCode("Ada Obi", async (c) => ["ada"].includes(c))).toBe("ada2");
    expect(await pickCode("Ada", async (c) => ["ada", "ada2", "ada3"].includes(c))).toBe("ada4");
  });
  it("skips a code that is not allowed, such as a reserved word", async () => {
    expect(await pickCode("Admin Person", async () => false)).toBe("admin2");
  });
  it("falls back to random digits once the numbered ones run out", async () => {
    const taken = async (c: string) => /^ada(\d{1,2})?$/.test(c);
    const c = await pickCode("Ada", taken, () => 0.123);
    expect(c).toMatch(/^ada\d{5}$/);
  });
});

describe("validateCode", () => {
  it("lowercases and accepts a simple code", () => {
    expect(validateCode(" Ada_O ")).toEqual({ ok: true, value: "ada_o" });
  });
  it("refuses codes that are too short, long, odd or reserved", () => {
    for (const c of ["ab", "x".repeat(21), "1ada", "ada-o", "ada o", "admin", "", 5, null]) expect(validateCode(c).ok, String(c)).toBe(false);
  });
});
