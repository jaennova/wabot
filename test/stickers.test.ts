import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { extractAudio, makeSticker, readStickerMeta, splitEmojis, stickerToImage } from "../src/stickers.js";

const run = promisify(execFile);

async function redPng(): Promise<Buffer> {
  return sharp({ create: { width: 120, height: 80, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } })
    .png()
    .toBuffer();
}

async function sampleVideo(withAudio: boolean): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-video-test-"));
  try {
    const output = join(dir, "clip.mp4");
    const ffmpeg = process.env.FFMPEG_PATH?.trim() || "ffmpeg";
    const audioInputs = withAudio ? ["-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest"] : [];
    await run(
      ffmpeg,
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=640x360:rate=12:duration=1",
        ...audioInputs,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        ...(withAudio ? ["-c:a", "aac"] : []),
        output,
      ],
      { maxBuffer: 10_000_000 },
    );
    return readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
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

  it("convierte un video en sticker animado dentro de 512 px", async () => {
    const output = await makeSticker(await sampleVideo(true), { pack: "Video", author: "wabot" });
    expect(output.isAnimated).toBe(true);
    expect(output.width).toBe(512);
    expect(output.height).toBeLessThanOrEqual(512);
    expect(output.sticker.length).toBeLessThanOrEqual(1_000_000);
    expect(await readStickerMeta(output.sticker)).toEqual({ pack: "Video", author: "wabot" });
  }, 20_000);

  it("extrae el audio del video como Ogg Opus", async () => {
    const audio = await extractAudio(await sampleVideo(true));
    expect(audio.subarray(0, 4).toString("latin1")).toBe("OggS");
    expect(audio.subarray(0, 512).includes("OpusHead")).toBe(true);
    expect(audio.length).toBeLessThan(1_000_000);
  }, 20_000);

  it("avisa si el video no tiene audio", async () => {
    await expect(extractAudio(await sampleVideo(false))).rejects.toThrow(/no tiene audio/);
  }, 20_000);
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
