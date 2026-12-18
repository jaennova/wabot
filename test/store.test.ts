import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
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
    expect(store.group("grupo@g.us")).toMatchObject({
      welcome: false,
      antilink: false,
      antiflood: false,
      antibadword: false,
      badwords: [],
      warnLimit: config.defaultWarnLimit,
      warnings: {},
    });
  });

  it("arranca en modo public sin anticall y con alertas", async () => {
    const { store } = await makeStore();
    expect(store.global()).toEqual({ mode: "public", anticall: false, alerts: true });
  });

  it("persiste cambios entre instancias", async () => {
    const { store, dir } = await makeStore();
    await store.updateGroup("grupo@g.us", {
      welcome: true,
      warnLimit: 5,
      rules: "No links",
      schedule: { close: "23:00", open: "08:00" },
    });
    await store.addWarning("grupo@g.us", "56911111111@s.whatsapp.net", 1);
    await store.updateGlobal({ mode: "admin", anticall: true });
    await store.flush();

    const reloaded = new Store(dir);
    await reloaded.load();
    const settings = reloaded.group("grupo@g.us");
    expect(settings.welcome).toBe(true);
    expect(settings.warnLimit).toBe(5);
    expect(settings.rules).toBe("No links");
    expect(settings.schedule).toEqual({ close: "23:00", open: "08:00" });
    expect(settings.warnings["56911111111@s.whatsapp.net"]).toBe(1);
    expect(reloaded.global()).toEqual({ mode: "admin", anticall: true, alerts: true });
  });

  it("persiste y borra recordatorios", async () => {
    const { store, dir } = await makeStore();
    await store.addReminder({ id: "abc123", chat: "g@g.us", user: "u@s.whatsapp.net", text: "pagar", at: 1_000 });
    await store.addReminder({ id: "def456", chat: "g@g.us", text: "llamar", at: 2_000 });
    await store.flush();

    const reloaded = new Store(dir);
    await reloaded.load();
    expect(reloaded.reminders()).toHaveLength(2);
    expect(reloaded.reminders()[0]).toMatchObject({ id: "abc123", text: "pagar", at: 1_000 });

    expect(await reloaded.removeReminder("abc123")).toBe(true);
    expect(await reloaded.removeReminder("no-existe")).toBe(false);
    expect(reloaded.reminders().map((item) => item.id)).toEqual(["def456"]);
  });

  it("ignora recordatorios corruptos en el archivo", async () => {
    const { dir } = await makeStore();
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(dir, "settings.json"),
      JSON.stringify({ reminders: [{ id: "ok", chat: "g@g.us", text: "hola", at: 5 }, { id: 3 }] }),
    );

    const reloaded = new Store(dir);
    await reloaded.load();
    expect(reloaded.reminders()).toHaveLength(1);
    expect(reloaded.global().alerts).toBe(true);
  });

  it("migra un archivo viejo sin los campos nuevos", async () => {
    const { dir } = await makeStore();
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(dir, "settings.json"),
      JSON.stringify({ groups: { "g@g.us": { welcome: true, antilink: true, warnings: {} } } }),
    );

    const reloaded = new Store(dir);
    await reloaded.load();
    expect(reloaded.group("g@g.us")).toMatchObject({
      welcome: true,
      antilink: true,
      warnLimit: config.defaultWarnLimit,
      badwords: [],
    });
    expect(reloaded.group("g@g.us").schedule).toBeUndefined();
    expect(reloaded.global().mode).toBe("public");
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
    expect(JSON.parse(raw)).toMatchObject({
      global: { mode: "public", anticall: false },
      groups: { "g@g.us": { antilink: true, warnLimit: config.defaultWarnLimit } },
    });
  });
});
