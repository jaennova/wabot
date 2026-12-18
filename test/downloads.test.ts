import { describe, expect, it } from "vitest";
import {
  buildYtDlpArgs,
  downloadErrorMessage,
  DownloadError,
  extractUrl,
  isValidUrl,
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

describe("buildYtDlpArgs", () => {
  const url = "https://youtu.be/xyz";

  it("video: pide mp4 hasta 720p sin playlist", () => {
    const args = buildYtDlpArgs(url, "video");
    expect(args).toContain("--no-playlist");
    expect(args).toContain("mp4");
    expect(args.join(" ")).toContain("height<=720");
    expect(args.at(-1)).toBe(url);
  });

  it("audio: extrae mp3 con ffmpeg", () => {
    const args = buildYtDlpArgs(url, "audio");
    expect(args).toContain("-x");
    expect(args).toContain("--audio-format");
    expect(args).toContain("mp3");
    expect(args.at(-1)).toBe(url);
  });
});

describe("downloadErrorMessage", () => {
  it("traduce los códigos a mensajes claros", () => {
    expect(downloadErrorMessage(new DownloadError("too-large"))).toContain("64 MB");
    expect(downloadErrorMessage(new DownloadError("missing-ytdlp"))).toContain("yt-dlp");
    expect(downloadErrorMessage(new DownloadError("invalid-url"))).toContain("http");
    expect(downloadErrorMessage(new Error("x"))).toContain("No pude descargar");
  });
});
