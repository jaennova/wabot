import { describe, expect, it } from "vitest";
import { groupLog } from "../src/groups.js";
import { parseDuration } from "../src/reminders.js";
import { formatLogLine, summarizeLog } from "../src/stats.js";
import { languageName } from "../src/translate.js";
import { weatherInfo } from "../src/weather.js";

describe("parseDuration", () => {
  it("entiende segundos, minutos, horas y días", () => {
    expect(parseDuration("30s")).toBe(30_000);
    expect(parseDuration("10m")).toBe(600_000);
    expect(parseDuration("2h")).toBe(7_200_000);
    expect(parseDuration("1d")).toBe(86_400_000);
  });

  it("entiende unidades en español y con espacios", () => {
    expect(parseDuration("10 minutos")).toBe(600_000);
    expect(parseDuration("2 horas")).toBe(7_200_000);
    expect(parseDuration("1 día")).toBe(86_400_000);
  });

  it("suma tramos compuestos", () => {
    expect(parseDuration("1h30m")).toBe(5_400_000);
    expect(parseDuration("1d 2h")).toBe(93_600_000);
  });

  it("rechaza formatos inválidos o vacíos", () => {
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("hola")).toBeNull();
    expect(parseDuration("10")).toBeNull();
    expect(parseDuration("10x")).toBeNull();
    expect(parseDuration("0m")).toBeNull();
    expect(parseDuration("-5m")).toBeNull();
  });
});

describe("summarizeLog", () => {
  const lines = [
    JSON.stringify({ at: "2026-01-01T10:00:00Z", kind: "command", command: "menu" }),
    JSON.stringify({ at: "2026-01-01T10:01:00Z", kind: "command", command: "menu" }),
    JSON.stringify({ at: "2026-01-01T10:02:00Z", kind: "command", command: "sticker" }),
    JSON.stringify({ at: "2026-01-01T10:03:00Z", kind: "denied", command: "kick" }),
    JSON.stringify({ at: "2026-01-01T10:04:00Z", kind: "action", message: "ok" }),
    JSON.stringify({ at: "2026-01-01T10:05:00Z", kind: "error", reason: "x" }),
    "línea rota",
    "",
  ];

  it("cuenta comandos, acciones, denegados y errores", () => {
    const summary = summarizeLog(lines);
    expect(summary.total).toBe(3);
    expect(summary.commands).toEqual({ menu: 2, sticker: 1 });
    expect(summary.actions).toBe(1);
    expect(summary.denied).toBe(1);
    expect(summary.errors).toBe(1);
  });

  it("ignora líneas que no son JSON", () => {
    expect(summarizeLog(["basura", "{"]).total).toBe(0);
  });
});

describe("formatLogLine", () => {
  it("convierte una línea JSON en texto legible", () => {
    const line = JSON.stringify({
      at: "2026-01-01T10:00:00Z",
      kind: "command",
      command: "menu",
      user: "+56911111111",
    });
    const formatted = formatLogLine(line);
    expect(formatted).toContain("command");
    expect(formatted).toContain("command=menu");
    expect(formatted).toContain("user=+56911111111");
  });

  it("deja intacta una línea inválida", () => {
    expect(formatLogLine("texto raro")).toBe("texto raro");
  });

  it("muestra el nombre del grupo cuando está en el log", () => {
    const line = JSON.stringify({
      at: "2026-01-01T10:00:00Z",
      kind: "participants",
      action: "entró",
      chat: "120363@g.us",
      group: "Club de Pruebas",
      users: "+56911111111",
    });
    const formatted = formatLogLine(line);
    expect(formatted).toContain("participants");
    expect(formatted).toContain("group=Club de Pruebas");
  });
});

describe("groupLog", () => {
  it("devuelve el campo group si hay nombre", () => {
    expect(groupLog({ subject: "  Mi Grupo  " })).toEqual({ group: "Mi Grupo" });
  });

  it("omite el campo si no hay metadata o nombre", () => {
    expect(groupLog(undefined)).toEqual({});
    expect(groupLog({})).toEqual({});
    expect(groupLog({ subject: "   " })).toEqual({});
  });
});

describe("weatherInfo", () => {
  it("traduce códigos conocidos", () => {
    expect(weatherInfo(0)).toEqual({ label: "Despejado", emoji: "☀️" });
    expect(weatherInfo(95).label).toContain("Tormenta");
  });

  it("tiene fallback para códigos raros", () => {
    expect(weatherInfo(999).label).toBe("Sin datos");
  });
});

describe("languageName", () => {
  it("devuelve el nombre en español y cae al código", () => {
    expect(languageName("en")).toBe("Inglés");
    expect(languageName("xx")).toBe("XX");
  });
});
