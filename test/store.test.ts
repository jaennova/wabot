import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Store } from "../src/store.js";

const dirs: string[] = [];

async function makeStore(): Promise<{ store: Store; dir: string }> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-"));
  dirs.push(dir);
  const store = new Store(dir);
  await store.load();
  return { store, dir };
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("Store", () => {
  it("arranca con valores por defecto", async () => {
    const { store } = await makeStore();
    expect(store.group("grupo@g.us")).toEqual({ welcome: false, antilink: false, warnings: {} });
  });

  it("persiste cambios entre instancias", async () => {
    const { store, dir } = await makeStore();
    await store.updateGroup("grupo@g.us", { welcome: true });
    await store.addWarning("grupo@g.us", "56911111111@s.whatsapp.net", 1);
    await store.flush();

    const reloaded = new Store(dir);
    await reloaded.load();
    const settings = reloaded.group("grupo@g.us");
    expect(settings.welcome).toBe(true);
    expect(settings.warnings["56911111111@s.whatsapp.net"]).toBe(1);
  });

  it("acumula y resetea advertencias", async () => {
    const { store } = await makeStore();
    const user = "56911111111@s.whatsapp.net";
    expect(await store.addWarning("g@g.us", user)).toBe(1);
    expect(await store.addWarning("g@g.us", user)).toBe(2);
    await store.resetWarnings("g@g.us", user);
    expect(store.group("g@g.us").warnings[user]).toBeUndefined();
  });

  it("no baja de cero", async () => {
    const { store } = await makeStore();
    expect(await store.addWarning("g@g.us", "u@s.whatsapp.net", -5)).toBe(0);
  });

  it("escribe JSON válido y legible", async () => {
    const { store, dir } = await makeStore();
    await store.updateGroup("g@g.us", { antilink: true });
    await store.flush();

    const raw = await readFile(join(dir, "settings.json"), "utf8");
    expect(JSON.parse(raw)).toEqual({
      groups: { "g@g.us": { welcome: false, antilink: true, warnings: {} } },
    });
  });
});
