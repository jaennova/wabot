import { describe, expect, it } from "vitest";
import { formatAuditEvent } from "../src/logline.js";

describe("formatAuditEvent", () => {
  it("muestra GRUPO primero y no repite command", () => {
    const line = formatAuditEvent({
      kind: "command",
      command: "toimg",
      user: "+5217445288511",
      chat: "120363215945152194@g.us",
      group: "hola",
    });
    expect(line).toBe(
      "GRUPO=hola command=toimg user=+5217445288511 chat=120363215945152194@g.us",
    );
    expect(line).not.toContain("command command");
  });

  it("cita nombres de grupo con espacios", () => {
    const line = formatAuditEvent({ kind: "command", command: "menu", group: "Mi Grupo" });
    expect(line).toBe('GRUPO="Mi Grupo" command=menu');
  });

  it("omite GRUPO en chats privados", () => {
    const line = formatAuditEvent({
      kind: "command",
      command: "ping",
      user: "+5217445288511",
      chat: "5217445288511@s.whatsapp.net",
    });
    expect(line).toBe("command=ping user=+5217445288511 chat=5217445288511@s.whatsapp.net");
  });

  it("mantiene la etiqueta en acciones y errores", () => {
    expect(
      formatAuditEvent({ kind: "action", group: "hola", command: "toimg", message: "sticker creado" }),
    ).toBe('action GRUPO=hola command=toimg message="sticker creado"');
    expect(formatAuditEvent({ kind: "error", group: "hola", reason: "fallo" })).toBe(
      "error GRUPO=hola reason=fallo",
    );
  });
});
