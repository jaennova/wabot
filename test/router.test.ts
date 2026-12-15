import { describe, expect, it } from "vitest";
import { findCommand, parseCommand } from "../src/router.js";
import type { Command } from "../src/types.js";

const prefixes = [".", "/"];

describe("parseCommand", () => {
  it("lee prefijo, comando y argumentos", () => {
    expect(parseCommand(".kick 56912345678 motivo", prefixes)).toEqual({
      command: "kick",
      args: ["56912345678", "motivo"],
    });
  });

  it("acepta cualquiera de los prefijos", () => {
    expect(parseCommand("/menu", prefixes)).toEqual({ command: "menu", args: [] });
  });

  it("normaliza el nombre a minúsculas", () => {
    expect(parseCommand(".MENU", prefixes)?.command).toBe("menu");
  });

  it("ignora texto sin prefijo", () => {
    expect(parseCommand("hola bot", prefixes)).toBeNull();
  });

  it("ignora un prefijo solo", () => {
    expect(parseCommand(".", prefixes)).toBeNull();
  });

  it("ignora texto vacío", () => {
    expect(parseCommand("   ", prefixes)).toBeNull();
  });

  it("no confunde un prefijo con el nombre del comando", () => {
    expect(parseCommand(". menu", prefixes)).toEqual({ command: "menu", args: [] });
  });
});

describe("findCommand", () => {
  const example: Command = {
    name: "expulsar",
    aliases: ["kick"],
    description: "saca a alguien",
    category: "grupo",
    run: () => {},
  };
  const registry = [example];

  it("encuentra por nombre", () => {
    expect(findCommand(registry, "expulsar")).toBe(example);
  });

  it("encuentra por alias", () => {
    expect(findCommand(registry, "kick")).toBe(example);
  });

  it("devuelve undefined si no existe", () => {
    expect(findCommand(registry, "inexistente")).toBeUndefined();
  });
});
