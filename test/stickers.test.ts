import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeSticker, readStickerMeta, splitEmojis, stickerToImage } from "../src/stickers.js";

async function redPng(): Promise<Buffer> {
  return sharp({ create: { width: 120, height: 80, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } })
    .png()
    .toBuffer();
}

describe("stickers", () => {
  it("crea un WebP con los metadatos del pack", async () => {
    const output = await makeSticker(await redPng(), { pack: "Mi Pack", author: "Autor" });
    expect(output.sticker.length).toBeGreaterThan(0);
    expect(output.width).toBeGreaterThan(0);
    expect(output.height).toBeGreaterThan(0);
    expect(await readStickerMeta(output.sticker)).toEqual({ pack: "Mi Pack", author: "Autor" });
  });

  it("lee metadatos vacíos si el sticker no tiene", async () => {
    const plainWebp = await sharp(await redPng()).webp().toBuffer();
    expect(await readStickerMeta(plainWebp)).toEqual({});
  });

  it("convierte un sticker a PNG", async () => {
    const output = await makeSticker(await redPng(), { pack: "P", author: "A" });
    const png = await stickerToImage(output.sticker);
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe("png");
  });
});

describe("splitEmojis", () => {
  it("separa dos emojis unidos", () => {
    expect(splitEmojis(["😀😎"])).toEqual(["😀", "😎"]);
  });

  it("separa dos emojis con espacio", () => {
    expect(splitEmojis(["😀", "😎"])).toEqual(["😀", "😎"]);
  });

  it("respeta emojis compuestos", () => {
    expect(splitEmojis(["❤️", "👨‍👩‍👧"])).toEqual(["❤️", "👨‍👩‍👧"]);
  });
});
