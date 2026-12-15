import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { deletePack, listPacks, loadPack, saveStickerToPack, slugifyPack } from "../src/packs.js";

const dirs: string[] = [];

async function base(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-packs-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("slugifyPack", () => {
  it("normaliza espacios, acentos y mayúsculas", () => {
    expect(slugifyPack("Mis Stickers Ñoños!")).toBe("mis-stickers-nonos");
  });

  it("recorta caracteres raros", () => {
    expect(slugifyPack("  ¡¡Hola!!  ")).toBe("hola");
  });

  it("devuelve vacío si no queda nada usable", () => {
    expect(slugifyPack("***")).toBe("");
  });
});

describe("packs", () => {
  const chat = "120363000000000000@g.us";

  it("guarda, lista y carga stickers aislados por chat", async () => {
    const root = await base();
    const saved = await saveStickerToPack(root, chat, "Mis Favoritos", Buffer.from("uno"));
    expect(saved).toEqual({ slug: "mis-favoritos", count: 1 });
    await saveStickerToPack(root, chat, "Mis Favoritos", Buffer.from("dos"));
    await saveStickerToPack(root, "otro@g.us", "Mis Favoritos", Buffer.from("ajeno"));

    expect(await listPacks(root, chat)).toEqual([{ name: "mis-favoritos", count: 2 }]);

    const files = await loadPack(root, chat, "mis favoritos");
    expect(files.map((file) => file.toString())).toEqual(["uno", "dos"]);
  });

  it("limita cuántos stickers envía", async () => {
    const root = await base();
    for (let index = 0; index < 4; index += 1) {
      await saveStickerToPack(root, chat, "pack", Buffer.from(String(index)));
    }
    expect(await loadPack(root, chat, "pack", 2)).toHaveLength(2);
  });

  it("rechaza nombres inválidos", async () => {
    const root = await base();
    await expect(saveStickerToPack(root, chat, "***", Buffer.from("x"))).rejects.toThrow(/inválido/);
  });

  it("borra un pack completo", async () => {
    const root = await base();
    await saveStickerToPack(root, chat, "temporal", Buffer.from("x"));
    expect(await deletePack(root, chat, "temporal")).toBe(true);
    expect(await deletePack(root, chat, "temporal")).toBe(false);
    expect(await listPacks(root, chat)).toEqual([]);
  });

  it("devuelve listas vacías si no hay nada", async () => {
    const root = await base();
    expect(await listPacks(root, chat)).toEqual([]);
    expect(await loadPack(root, chat, "nada")).toEqual([]);
  });
});
