import { describe, expect, it } from "vitest";
import { COMMAND_CATEGORIES, selectCategories } from "../src/commands/categories.js";
import { commands } from "../src/commands/index.js";
import { defineCommands } from "../src/commands/registry.js";
import type { Command } from "../src/types.js";

describe("COMMAND_CATEGORIES", () => {
  it("todas las categorías del registro existen", () => {
    const known = new Set(COMMAND_CATEGORIES.map((category) => category.id));
    for (const command of commands) {
      expect(known.has(command.category)).toBe(true);
    }
  });

  it("cada categoría tiene al menos un comando", () => {
    for (const category of COMMAND_CATEGORIES) {
      expect(commands.some((command) => command.category === category.id)).toBe(true);
    }
  });

  it("filtra por nombre, acentos e inglés", () => {
    expect(selectCategories("moderación")[0]?.id).toBe("moderacion");
    expect(selectCategories("moderation")[0]?.id).toBe("moderacion");
    expect(selectCategories("group")[0]?.id).toBe("grupo");
    expect(selectCategories("nada")).toEqual([]);
  });
});

describe("registro", () => {
  it("todos los comandos tienen nombre, inglés y descripción", () => {
    for (const command of commands) {
      expect(command.name.length).toBeGreaterThan(1);
      expect(command.english.length).toBeGreaterThan(1);
      expect(command.description.trim().length).toBeGreaterThan(0);
      expect(command.name).toBe(command.name.toLowerCase());
      expect(command.english).toBe(command.english.toLowerCase());
    }
  });

  it("las abreviaturas son cortas y sin prefijo", () => {
    for (const command of commands) {
      for (const alias of command.short ?? []) {
        expect(alias).toMatch(/^[a-z0-9]{1,8}$/);
      }
    }
  });

  it("no hay comandos repetidos", () => {
    const names = commands.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("rechaza un comando en la categoría equivocada", () => {
    const wrong: Command = {
      name: "x",
      english: "x",
      description: "x",
      category: "info",
      run: () => {},
    };
    expect(() => defineCommands({ utilidad: [wrong] })).toThrow(/categoría/);
  });

  it("rechaza alias duplicados", () => {
    const a: Command = { name: "uno", english: "one", description: "", category: "info", run: () => {} };
    const b: Command = { name: "dos", english: "two", short: ["one"], description: "", category: "info", run: () => {} };
    expect(() => defineCommands({ info: [a, b] })).toThrow(/duplicado/);
  });
});
