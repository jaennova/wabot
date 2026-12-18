import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { commands } from "../src/commands/index.js";
import { renderMenu } from "../src/commands/menu.js";

const base = { commands, prefix: ".", isGroup: true, filter: "" };

describe("renderMenu", () => {
  it("muestra encabezado, categorías y comandos", () => {
    const text = renderMenu({ ...base, greetingName: "Ana" })!;
    expect(text).toContain(config.botName);
    expect(text).toContain(`*${config.botName}*`);
    expect(text).toContain(config.menuGreeting);
    expect(text).toContain(`${config.menuGreeting}, *Ana*`);
    expect(text).toContain("*ℹ️ Información*");
    expect(text).toContain("*🛡️ Moderación*");
    expect(text).toContain("*🎨 Stickers*");
    expect(text).toContain("`.menu`");
    expect(text).toContain("_(.help · .h)_");
    expect(text).toContain("_(.s)_");
    expect(text).toContain("> 💡");
  });

  it("oculta los comandos de grupo en privado", () => {
    const text = renderMenu({ ...base, isGroup: false })!;
    expect(text).not.toContain("`.expulsar`");
    expect(text).toContain("`.menu`");
    expect(text).toContain("solo dentro de un grupo");
  });

  it("filtra por categoría sin importar acentos", () => {
    const text = renderMenu({ ...base, filter: "moderacion" })!;
    expect(text).toContain("*🛡️ Moderación*");
    expect(text).not.toContain("Información");
    expect(text).not.toContain("Filtra con");
  });

  it("acepta nombres en inglés", () => {
    expect(renderMenu({ ...base, filter: "group" })).toContain("*👥 Grupos*");
    expect(renderMenu({ ...base, filter: "stickers" })).toContain("*🎨 Stickers*");
  });

  it("devuelve null si la categoría no existe", () => {
    expect(renderMenu({ ...base, filter: "inexistente" })).toBeNull();
  });

  it("no repite el nombre canónico en los alias", () => {
    const text = renderMenu({ ...base, filter: "stickers" })!;
    expect(text).toContain("> `.sticker` —");
    expect(text).toContain("· _(.s)_");
    expect(text).not.toContain("(.sticker");
  });
});
