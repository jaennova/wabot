import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import {
  buildYtDlpArgs,
  downloadErrorMessage,
  DownloadError,
  extractUrl,
  isValidUrl,
  resolveTarget,
} from "../src/downloader.js";

describe("isValidUrl", () => {
  it("acepta http y https", () => {
    expect(isValidUrl("https://www.youtube.com/watch?v=abc")).toBe(true);
    expect(isValidUrl("http://example.com/video")).toBe(true);
  });

  it("rechaza protocolos raros o texto", () => {
    expect(isValidUrl("ftp://example.com/x")).toBe(false);
    expect(isValidUrl("javascript:alert(1)")).toBe(false);
    expect(isValidUrl("hola")).toBe(false);
  });
});

describe("extractUrl", () => {
  it("saca el enlace aunque venga con texto y signo final", () => {
    expect(extractUrl("mira https://vt.tiktok.com/abc123.")).toBe("https://vt.tiktok.com/abc123");
    expect(extractUrl("https://youtu.be/xyz?t=10, pon atención")).toBe("https://youtu.be/xyz?t=10");
  });

  it("devuelve null si no hay enlace", () => {
    expect(extractUrl("sin enlace")).toBeNull();
  });
});

describe("resolveTarget", () => {
  it("usa el enlace tal cual si es una URL", () => {
    expect(resolveTarget("https://www.youtube.com/watch?v=abc")).toBe(
      "https://www.youtube.com/watch?v=abc",
    );
  });

  it("convierte texto en búsqueda del primer resultado de YouTube", () => {
    expect(resolveTarget("la cumbia de los trapos")).toBe("ytsearch1:la cumbia de los trapos");
    expect(resolveTarget("  la   cumbia  de los trapos ")).toBe("ytsearch1:la cumbia de los trapos");
  });

  it("rechaza vacío o protocolos inválidos", () => {
    expect(resolveTarget("   ")).toBeNull();
    expect(resolveTarget("ftp://example.com/x")).toBeNull();
  });
});

describe("buildYtDlpArgs", () => {
  const url = "https://youtu.be/xyz";

  it("video: pide mp4 hasta 720p sin playlist", () => {
    const args = buildYtDlpArgs(url, "video");
    expect(args).toContain("--no-playlist");
    expect(args).toContain("mp4");
    expect(args.join(" ")).toContain(`height<=${config.downloadVideoHeight}`);
    expect(args.at(-1)).toBe(url);
  });

  it("audio: extrae mp3 con ffmpeg", () => {
    const args = buildYtDlpArgs(url, "audio");
    expect(args).toContain("-x");
    expect(args).toContain("--audio-format");
    expect(args).toContain("mp3");
    expect(args.at(-1)).toBe(url);
  });

  it("audio por búsqueda: pasa el ytsearch1 como objetivo", () => {
    const term = resolveTarget("la cumbia de los trapos")!;
    const args = buildYtDlpArgs(term, "audio");
    expect(args.at(-1)).toBe("ytsearch1:la cumbia de los trapos");
  });
});

describe("downloadErrorMessage", () => {
  it("traduce los códigos a mensajes claros", () => {
    expect(downloadErrorMessage(new DownloadError("too-large"))).toContain(`${config.downloadMaxMb} MB`);
    expect(downloadErrorMessage(new DownloadError("missing-ytdlp"))).toContain("yt-dlp");
    expect(downloadErrorMessage(new DownloadError("invalid-input"))).toContain("enlace");
    expect(downloadErrorMessage(new Error("x"))).toContain("No pude descargar");
  });
});
