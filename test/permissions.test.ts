import type { GroupMetadata } from "baileys";
import { describe, expect, it } from "vitest";
import { checkAccess, isGroupAdmin, isOwner } from "../src/permissions.js";
import type { Command, PermissionState } from "../src/types.js";

function group(participants: GroupMetadata["participants"]): GroupMetadata {
  return {
    id: "120363000000000000@g.us",
    subject: "Prueba",
    owner: participants[0]?.id,
    participants,
  } as GroupMetadata;
}

const baseState: PermissionState = { isGroup: true, owner: false, admin: false, botAdmin: false };

describe("isOwner", () => {
  it("compara por dígitos sin importar el formato", () => {
    expect(isOwner(new Set(["56912345678@s.whatsapp.net"]), "56912345678")).toBe(true);
  });

  it("no matchea a otra persona", () => {
    expect(isOwner(new Set(["56900000000@s.whatsapp.net"]), "56912345678")).toBe(false);
  });

  it("sin número de dueño configurado no hay dueño", () => {
    expect(isOwner(new Set(["56912345678@s.whatsapp.net"]), "")).toBe(false);
  });
});

describe("isGroupAdmin", () => {
  it("reconoce admin por jid", () => {
    const metadata = group([
      { id: "56911111111@s.whatsapp.net", admin: "admin" },
      { id: "56922222222@s.whatsapp.net", admin: null },
    ]);
    expect(isGroupAdmin(metadata, new Set(["56911111111@s.whatsapp.net"]))).toBe(true);
  });

  it("reconoce admin aunque WhatsApp entregue un lid", () => {
    const metadata = group([
      { id: "123456789012345@lid", phoneNumber: "56911111111@s.whatsapp.net", admin: "superadmin" },
    ]);
    expect(isGroupAdmin(metadata, new Set(["56911111111@s.whatsapp.net"]))).toBe(true);
  });

  it("un miembro común no es admin", () => {
    const metadata = group([{ id: "56922222222@s.whatsapp.net", admin: null }]);
    expect(isGroupAdmin(metadata, new Set(["56922222222@s.whatsapp.net"]))).toBe(false);
  });

  it("sin metadata no hay admin", () => {
    expect(isGroupAdmin(undefined, new Set(["56922222222@s.whatsapp.net"]))).toBe(false);
  });
});

describe("checkAccess", () => {
  const adminCommand: Command = {
    name: "expulsar",
    english: "kick",
    description: "x",
    category: "grupo",
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    run: () => {},
  };

  it("deja pasar a un admin cuando el bot también lo es", () => {
    expect(checkAccess(adminCommand, { ...baseState, admin: true, botAdmin: true })).toBeNull();
  });

  it("corta fuera de un grupo", () => {
    expect(checkAccess(adminCommand, { ...baseState, isGroup: false })).toContain("grupos");
  });

  it("corta a un miembro común", () => {
    expect(checkAccess(adminCommand, { ...baseState, botAdmin: true })).toContain("administrador");
  });

  it("avisa cuando al bot le falta admin", () => {
    expect(checkAccess(adminCommand, { ...baseState, admin: true })).toContain("Necesito ser administrador");
  });

  it("el dueño saltea el requisito de admin del grupo", () => {
    expect(checkAccess(adminCommand, { ...baseState, owner: true, botAdmin: true })).toBeNull();
  });

  it("el dueño no saltea el requisito del bot", () => {
    expect(checkAccess(adminCommand, { ...baseState, owner: true })).toContain("Necesito ser administrador");
  });
});
