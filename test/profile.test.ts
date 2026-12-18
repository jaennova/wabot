import { describe, expect, it } from "vitest";
import { filterCommandsForProfile, isCommandAllowed, PROFILE_CATEGORIES } from "../src/commands/availability.js";
import { commands } from "../src/commands/index.js";
import { renderMenu } from "../src/commands/menu.js";
import { parseProfile } from "../src/config.js";

describe("parseProfile", () => {
  it("acepta los enfoques en español e inglés", () => {
    expect(parseProfile("grupos")).toBe("grupos");
    expect(parseProfile("groups")).toBe("grupos");
    expect(parseProfile("personal")).toBe("personal");
    expect(parseProfile("personas")).toBe("personal");
    expect(parseProfile("empresa")).toBe("empresa");
    expect(parseProfile("negocios")).toBe("empresa");
    expect(parseProfile("business")).toBe("empresa");
    expect(parseProfile("completo")).toBe("grupos");
  });

  it("cae en grupos si viene vacío o desconocido", () => {
    expect(parseProfile(undefined)).toBe("grupos");
    expect(parseProfile("")).toBe("grupos");
    expect(parseProfile("inventado")).toBe("grupos");
  });
});

describe("enfoques", () => {
  const names = (profile: "grupos" | "personal" | "empresa") =>
    filterCommandsForProfile(commands, profile).map((command) => command.name);

  it("grupos conserva todos los comandos", () => {
    expect(names("grupos")).toHaveLength(commands.length);
  });

  it("personal quita administración de grupos y moderación", () => {
    const active = names("personal");
    expect(active).toContain("menu");
    expect(active).toContain("sticker");
    expect(active).toContain("audio");
    expect(active).toContain("ia");
    expect(active).not.toContain("expulsar");
    expect(active).not.toContain("antilink");
  });

  it("empresa deja solo información y utilidades", () => {
    const active = names("empresa");
    expect(active).toContain("menu");
    expect(active).toContain("ia");
    expect(active).toContain("traducir");
    expect(active).not.toContain("sticker");
    expect(active).not.toContain("expulsar");
    expect(active).not.toContain("antilink");
  });

  it("isCommandAllowed respeta las categorías de cada enfoque", () => {
    for (const category of PROFILE_CATEGORIES.empresa) {
      expect(PROFILE_CATEGORIES.empresa).toContain(category);
    }
    expect(isCommandAllowed(commands.find((command) => command.name === "ia")!, "empresa")).toBe(true);
    expect(isCommandAllowed(commands.find((command) => command.name === "sticker")!, "empresa")).toBe(false);
  });

  it("el menú oculta las categorías fuera del enfoque", () => {
    const personal = renderMenu({ commands, prefix: ".", isGroup: true, filter: "", profile: "personal" })!;
    expect(personal).toContain("*🎨 Stickers*");
    expect(personal).toContain("*🧰 Utilidades*");
    expect(personal).not.toContain("*🛡️ Moderación*");
    expect(personal).not.toContain("*👥 Grupos*");
    expect(renderMenu({ commands, prefix: ".", isGroup: true, filter: "moderacion", profile: "personal" })).toBeNull();
  });
});
