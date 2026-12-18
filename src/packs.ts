import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { config } from "./config.js";

let sequence = 0;

export function slugifyPack(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

function chatKey(jid: string): string {
  return jid.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function packDir(baseDir: string, jid: string, slug: string): string {
  return join(baseDir, "packs", chatKey(jid), slug);
}

export async function saveStickerToPack(
  baseDir: string,
  jid: string,
  packName: string,
  buffer: Buffer,
): Promise<{ slug: string; count: number }> {
  const slug = slugifyPack(packName);
  if (!slug) throw new Error("nombre de pack inválido");

  const dir = packDir(baseDir, jid, slug);
  await mkdir(dir, { recursive: true });
  const entries = (await readdir(dir)).filter((file) => file.endsWith(".webp"));
  if (entries.length >= config.packMaxStickers) {
    throw new Error(`el pack ya tiene ${config.packMaxStickers} stickers`);
  }

  sequence = (sequence + 1) % 1_000_000;
  const order = `${String(Date.now()).padStart(13, "0")}-${String(sequence).padStart(6, "0")}`;
  const file = join(dir, `${order}-${randomBytes(2).toString("hex")}.webp`);
  await writeFile(file, buffer, { mode: 0o600 });
  return { slug, count: entries.length + 1 };
}

async function countWebp(dir: string): Promise<number> {
  try {
    const entries = await readdir(dir);
    return entries.filter((file) => file.endsWith(".webp")).length;
  } catch {
    return 0;
  }
}

export async function listPacks(baseDir: string, jid: string): Promise<{ name: string; count: number }[]> {
  const root = join(baseDir, "packs", chatKey(jid));
  let entries: string[];
  try {
    const info = await stat(root);
    if (!info.isDirectory()) return [];
    entries = await readdir(root);
  } catch {
    return [];
  }

  const packs: { name: string; count: number }[] = [];
  for (const name of entries.sort()) {
    const count = await countWebp(join(root, name));
    if (count > 0) packs.push({ name, count });
  }
  return packs;
}

export async function loadPack(
  baseDir: string,
  jid: string,
  packName: string,
  limit = config.packMaxSend,
): Promise<Buffer[]> {
  const slug = slugifyPack(packName);
  if (!slug) return [];
  const dir = packDir(baseDir, jid, slug);
  let files: string[];
  try {
    files = (await readdir(dir)).filter((file) => file.endsWith(".webp")).sort();
  } catch {
    return [];
  }
  const selected = files.slice(0, Math.max(0, limit));
  return Promise.all(selected.map((file) => readFile(join(dir, file))));
}

export async function deletePack(baseDir: string, jid: string, packName: string): Promise<boolean> {
  const slug = slugifyPack(packName);
  if (!slug) return false;
  const dir = packDir(baseDir, jid, slug);
  const had = (await countWebp(dir)) > 0;
  await rm(dir, { recursive: true, force: true });
  return had;
}
