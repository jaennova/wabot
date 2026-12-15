import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { makeSticker, type StickerMeta, type StickerOutput } from "./stickers.js";

const run = promisify(execFile);

const COLORS = ["#ff3b3b", "#ff9f1c", "#ffe600", "#4cd964", "#1e90ff", "#9b59b6"];
const FRAMES = 12;
const FPS = 12;

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function frameSvg(text: string, frame: number): string {
  const color = COLORS[frame % COLORS.length] ?? "#ffffff";
  const fontSize = Math.max(36, Math.min(96, Math.floor(440 / Math.max(1, text.length * 0.62))));
  const offset = Math.round(Math.sin(frame / 2) * 10);
  const label = escapeXml(text);
  const baseline = 256 + Math.round(Math.cos(frame / 2) * 6);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">',
    '<rect width="512" height="512" fill="#111111"/>',
    `<text x="${256 + offset}" y="${baseline}" fill="${color}" font-family="sans-serif" font-weight="bold"`,
    ` font-size="${fontSize}" text-anchor="middle" dominant-baseline="middle">${label}</text>`,
    "</svg>",
  ].join("");
}

/** Texto a sticker animado: 12 cuadros con color y movimiento. */
export async function makeAnimatedTextSticker(text: string, meta: StickerMeta): Promise<StickerOutput> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-attp-"));
  try {
    for (let frame = 0; frame < FRAMES; frame += 1) {
      const png = await sharp(Buffer.from(frameSvg(text, frame))).png().toBuffer();
      await writeFile(join(dir, `f-${String(frame).padStart(2, "0")}.png`), png);
    }

    const output = join(dir, "out.webp");
    const ffmpeg = process.env.FFMPEG_PATH?.trim() || "ffmpeg";
    await run(
      ffmpeg,
      [
        "-y",
        "-framerate",
        String(FPS),
        "-i",
        join(dir, "f-%02d.png"),
        "-c:v",
        "libwebp_anim",
        "-q:v",
        "70",
        "-loop",
        "0",
        output,
      ],
      { maxBuffer: 10_000_000 },
    );

    const raw = await readFile(output);
    return makeSticker(raw, meta);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
