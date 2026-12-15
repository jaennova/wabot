import type { WASocket } from "baileys";
import { afterEach, describe, expect, it } from "vitest";
import { clearIdentityCache, expandIdentities } from "../src/identity.js";

function fakeSocket(mapping: { lidToPn?: Record<string, string>; pnToLid?: Record<string, string> }): WASocket {
  return {
    signalRepository: {
      lidMapping: {
        getPNForLID: async (lid: string) => mapping.lidToPn?.[lid] ?? null,
        getLIDForPN: async (pn: string) => mapping.pnToLid?.[pn] ?? null,
      },
    },
  } as unknown as WASocket;
}

afterEach(() => clearIdentityCache());

describe("expandIdentities", () => {
  it("agrega el teléfono cuando el autor llega como lid", async () => {
    const sock = fakeSocket({ lidToPn: { "123456789012345@lid": "56911111111@s.whatsapp.net" } });

    const ids = await expandIdentities(sock, ["123456789012345@lid"]);

    expect(ids.has("123456789012345@lid")).toBe(true);
    expect(ids.has("56911111111@s.whatsapp.net")).toBe(true);
  });

  it("agrega el lid cuando el autor llega como teléfono", async () => {
    const sock = fakeSocket({ pnToLid: { "56911111111@s.whatsapp.net": "999999999999999@lid" } });

    const ids = await expandIdentities(sock, ["56911111111@s.whatsapp.net"]);

    expect(ids.has("999999999999999@lid")).toBe(true);
  });

  it("no inventa nada si no hay mapeo", async () => {
    const sock = fakeSocket({});
    const ids = await expandIdentities(sock, ["56911111111@s.whatsapp.net"]);

    expect([...ids]).toEqual(["56911111111@s.whatsapp.net"]);
  });

  it("no rompe si el socket no expone el repositorio", async () => {
    const sock = {} as WASocket;
    const ids = await expandIdentities(sock, ["56911111111@s.whatsapp.net"]);

    expect(ids.has("56911111111@s.whatsapp.net")).toBe(true);
  });

  it("normaliza el jid de entrada", async () => {
    const sock = fakeSocket({});
    const ids = await expandIdentities(sock, ["56911111111:12@s.whatsapp.net"]);

    expect(ids.has("56911111111@s.whatsapp.net")).toBe(true);
  });
});
