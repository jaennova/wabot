import type { WAMessage } from "baileys";
import { describe, expect, it } from "vitest";
import { resolveMedia, unwrapMessage } from "../src/media.js";

function message(overrides: Partial<WAMessage>): WAMessage {
  return {
    key: { remoteJid: "g@g.us", fromMe: false, id: "ABC" },
    ...overrides,
  } as WAMessage;
}

describe("unwrapMessage", () => {
  it("desenvuelve mensajes efímeros y de una sola vista", () => {
    const inner = { imageMessage: { caption: "hola" } };
    expect(unwrapMessage({ ephemeralMessage: { message: inner } })).toEqual(inner);
    expect(unwrapMessage({ viewOnceMessageV2: { message: { videoMessage: {} } } })).toEqual({ videoMessage: {} });
  });

  it("devuelve el mismo mensaje si no hay envoltorio", () => {
    const inner = { conversation: "hola" };
    expect(unwrapMessage(inner)).toEqual(inner);
  });
});

describe("resolveMedia", () => {
  it("encuentra una imagen propia con caption", () => {
    const msg = message({ message: { imageMessage: { caption: ".s" } } });
    expect(resolveMedia(msg)?.kind).toBe("image");
    expect(resolveMedia(msg)?.message.message).toEqual({ imageMessage: { caption: ".s" } });
  });

  it("encuentra un video citado", () => {
    const msg = message({
      message: {
        extendedTextMessage: {
          text: ".s",
          contextInfo: {
            stanzaId: "ORIG",
            participant: "56911111111@s.whatsapp.net",
            quotedMessage: { videoMessage: { caption: "mira" } },
          },
        },
      },
    });
    const target = resolveMedia(msg);
    expect(target?.kind).toBe("video");
    expect(target?.message.key.id).toBe("ORIG");
    expect(target?.message.key.participant).toBe("56911111111@s.whatsapp.net");
  });

  it("encuentra un sticker dentro de un mensaje de una sola vista", () => {
    const msg = message({
      message: { viewOnceMessage: { message: { stickerMessage: {} } } },
    });
    expect(resolveMedia(msg)?.kind).toBe("sticker");
  });

  it("acepta documentos que son imagen", () => {
    const msg = message({ message: { documentMessage: { mimetype: "image/png" } } });
    expect(resolveMedia(msg)?.kind).toBe("document");
  });

  it("ignora documentos que no son imagen", () => {
    const msg = message({ message: { documentMessage: { mimetype: "application/pdf" } } });
    expect(resolveMedia(msg)).toBeNull();
  });

  it("devuelve null si no hay media ni citada", () => {
    expect(resolveMedia(message({ message: { conversation: ".s" } }))).toBeNull();
    expect(resolveMedia(message({}))).toBeNull();
  });

  it("ignora una cita de solo texto", () => {
    const msg = message({
      message: {
        extendedTextMessage: {
          text: ".s",
          contextInfo: { stanzaId: "1", quotedMessage: { conversation: "hola" } },
        },
      },
    });
    expect(resolveMedia(msg)).toBeNull();
  });
});
