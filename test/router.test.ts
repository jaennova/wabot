import { describe, expect, it } from "vitest";
import { commands } from "../src/commands/index.js";
import { assertUniqueCommands, findCommand, parseCommand } from "../src/router.js";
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
    english: "kick",
    short: ["k"],
    description: "saca a alguien",
    category: "grupo",
    run: () => {},
  };
  const registry = [example];

  it("encuentra por nombre en español", () => {
    expect(findCommand(registry, "expulsar")).toBe(example);
  });

  it("encuentra por nombre en inglés", () => {
    expect(findCommand(registry, "kick")).toBe(example);
  });

  it("encuentra por abreviatura", () => {
    expect(findCommand(registry, "k")).toBe(example);
  });

  it("no distingue mayúsculas", () => {
    expect(findCommand(registry, "KICK")).toBe(example);
  });

  it("devuelve undefined si no existe", () => {
    expect(findCommand(registry, "inexistente")).toBeUndefined();
  });
});

describe("registro de comandos", () => {
  it("no tiene alias duplicados", () => {
    expect(() => assertUniqueCommands(commands)).not.toThrow();
  });

  it("detecta un alias duplicado", () => {
    const a: Command = { name: "uno", english: "one", category: "info", description: "", run: () => {} };
    const b: Command = { name: "dos", english: "two", short: ["one"], category: "info", description: "", run: () => {} };
    expect(() => assertUniqueCommands([a, b])).toThrow(/duplicado/);
  });

  it("todos los comandos tienen nombre en inglés distinto o igual al español", () => {
    for (const command of commands) {
      expect(command.english.length).toBeGreaterThan(1);
    }
  });

  it("expulsar se invoca con .expulsar, .kick y .k", () => {
    expect(findCommand(commands, "expulsar")?.name).toBe("expulsar");
    expect(findCommand(commands, "kick")?.name).toBe("expulsar");
    expect(findCommand(commands, "k")?.name).toBe("expulsar");
    expect(findCommand(commands, "kick")).toMatchObject({
      groupOnly: true,
      adminOnly: true,
      botAdmin: true,
    });
  });

  it("sticker con audio se invoca con .stickeraudio, .soundsticker y .sa", () => {
    expect(findCommand(commands, "stickeraudio")?.name).toBe("stickeraudio");
    expect(findCommand(commands, "soundsticker")?.name).toBe("stickeraudio");
    expect(findCommand(commands, "sa")?.name).toBe("stickeraudio");
  });

  it("ya no registra emojimix ni backup", () => {
    expect(findCommand(commands, "emojimix")).toBeUndefined();
    expect(findCommand(commands, "backup")).toBeUndefined();
    expect(findCommand(commands, "bk")).toBeUndefined();
  });

  it("video y audio aceptan sus alias", () => {
    expect(findCommand(commands, "video")?.name).toBe("video");
    expect(findCommand(commands, "v")?.name).toBe("video");
    expect(findCommand(commands, "audio")?.name).toBe("audio");
    expect(findCommand(commands, "a")?.name).toBe("audio");
  });

  it("ia responde a .ia, .ai y .chat", () => {
    expect(findCommand(commands, "ia")?.name).toBe("ia");
    expect(findCommand(commands, "ai")?.name).toBe("ia");
    expect(findCommand(commands, "chat")?.name).toBe("ia");
  });
});
