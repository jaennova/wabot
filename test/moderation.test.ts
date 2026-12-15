import { beforeEach, describe, expect, it } from "vitest";
import { findBadword, floodExceeded, hasLink, normalizeText, resetFlood } from "../src/moderation.js";
import { parseOnOff } from "../src/commands/moderation.js";

describe("hasLink", () => {
  it("detecta http, www, wa.me y enlaces de grupo", () => {
    expect(hasLink("mirá https://ejemplo.com")).toBe(true);
    expect(hasLink("www.ejemplo.com")).toBe(true);
    expect(hasLink("wa.me/56911111111")).toBe(true);
    expect(hasLink("https://chat.whatsapp.com/ABC123")).toBe(true);
  });

  it("no confunde texto normal", () => {
    expect(hasLink("hola a todos")).toBe(false);
  });
});

describe("findBadword", () => {
  const list = ["tonto", "grosería"];

  it("encuentra la palabra ignorando mayúsculas y acentos", () => {
    expect(findBadword("Sos un TONTO", list)).toBe("tonto");
    expect(findBadword("qué GROSERIA", list)).toBe("grosería");
  });

  it("devuelve undefined si no hay coincidencia", () => {
    expect(findBadword("todo bien", list)).toBeUndefined();
  });

  it("ignora entradas vacías de la lista", () => {
    expect(findBadword("todo bien", ["", "  "])).toBeUndefined();
  });
});

describe("floodExceeded", () => {
  beforeEach(() => resetFlood());

  it("no salta con pocos mensajes", () => {
    for (let index = 0; index < 6; index += 1) {
      expect(floodExceeded("g|u", 1_000 + index * 100)).toBe(false);
    }
  });

  it("salta al superar el límite dentro de la ventana", () => {
    let exceeded = false;
    for (let index = 0; index < 7; index += 1) {
      exceeded = floodExceeded("g|u", 1_000 + index * 100);
    }
    expect(exceeded).toBe(true);
  });

  it("olvida mensajes viejos fuera de la ventana", () => {
    for (let index = 0; index < 6; index += 1) floodExceeded("g|u", 1_000);
    expect(floodExceeded("g|u", 30_000)).toBe(false);
  });

  it("separa por chat y usuario", () => {
    for (let index = 0; index < 6; index += 1) floodExceeded("g|u", 1_000);
    expect(floodExceeded("g|otro", 1_000)).toBe(false);
  });
});

describe("normalizeText", () => {
  it("saca acentos y baja a minúsculas", () => {
    expect(normalizeText("Canción")).toBe("cancion");
  });
});

describe("parseOnOff", () => {
  it("acepta variantes en español e inglés", () => {
    expect(parseOnOff("on")).toBe(true);
    expect(parseOnOff("sí")).toBe(true);
    expect(parseOnOff("1")).toBe(true);
    expect(parseOnOff("OFF")).toBe(false);
    expect(parseOnOff("no")).toBe(false);
    expect(parseOnOff("desactivar")).toBe(false);
  });

  it("devuelve null con algo inválido o vacío", () => {
    expect(parseOnOff("quizás")).toBeNull();
    expect(parseOnOff(undefined)).toBeNull();
  });
});
