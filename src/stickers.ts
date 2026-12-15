import { Sticker, StickerTypes, extractMetadata } from "wa-sticker-formatter";
import sharp from "sharp";

export interface StickerMeta {
  pack: string;
  author: string;
}

export interface StickerOutput {
  sticker: Buffer;
  isAnimated: boolean;
  width: number;
  height: number;
}

export async function makeSticker(buffer: Buffer, meta: StickerMeta): Promise<StickerOutput> {
  return new Sticker(buffer, {
    pack: meta.pack,
    author: meta.author,
    type: StickerTypes.DEFAULT,
    quality: 80,
  }).toMessage();
}

export async function readStickerMeta(buffer: Buffer): Promise<Partial<StickerMeta>> {
  try {
    const raw = await extractMetadata(buffer);
    const pack = raw["sticker-pack-name"];
    const author = raw["sticker-pack-publisher"];
    return {
      ...(typeof pack === "string" ? { pack } : {}),
      ...(typeof author === "string" ? { author } : {}),
    };
  } catch {
    return {};
  }
}

/** Convierte un sticker WebP en PNG (primer cuadro si es animado). */
export async function stickerToImage(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer).png().toBuffer();
}

/** Devuelve 1 o 2 emojis escritos juntos o separados por espacios. */
export function splitEmojis(args: readonly string[]): string[] {
  const segmenter = new Intl.Segmenter("es", { granularity: "grapheme" });
  const joined = args.join("");
  return [...segmenter.segment(joined)].map((part) => part.segment).filter(Boolean);
}

function codepointVariants(emoji: string): string[] {
  const points = [...emoji].map((char) => char.codePointAt(0) ?? 0);
  const bare = points.filter((point) => point !== 0xfe0f).map((point) => point.toString(16));
  const full = points.map((point) => point.toString(16));
  const variants = [bare.join("-"), full.join("-")];
  return [...new Set(variants)];
}

async function fetchTwemoji(emoji: string): Promise<Buffer> {
  for (const variant of codepointVariants(emoji)) {
    const url = `https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/${variant}.svg`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) continue;
      return Buffer.from(await response.arrayBuffer());
    } catch {
      // probamos la siguiente variante
    }
  }
  throw new Error(`no encontré el emoji ${emoji}`);
}

/** Combina dos emojis lado a lado en una imagen 512x512 (fondo transparente). */
export async function mixEmojis(first: string, second: string): Promise<Buffer> {
  const [left, right] = await Promise.all([fetchTwemoji(first), fetchTwemoji(second)]);
  const size = 230;
  const leftPng = await sharp(left, { density: 300 }).resize(size, size, { fit: "contain" }).png().toBuffer();
  const rightPng = await sharp(right, { density: 300 }).resize(size, size, { fit: "contain" }).png().toBuffer();

  return sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: leftPng, left: 16, top: 141 },
      { input: rightPng, left: 266, top: 141 },
    ])
    .png()
    .toBuffer();
}
