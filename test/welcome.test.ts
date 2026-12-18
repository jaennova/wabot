import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { nextScheduleAction } from "../src/scheduler.js";
import { isClosedAt, minutesOfDay, parseTime } from "../src/schedule.js";
import { defaultFarewell, defaultWelcome, renderTemplate } from "../src/template.js";

describe("renderTemplate", () => {
  it("reemplaza {user}, {grupo} y {miembros}", () => {
    const text = renderTemplate("Hola {user}, bienvenido a {grupo} ({miembros})", {
      user: "@56911111111",
      group: "Pruebas",
      members: 12,
    });
    expect(text).toBe("Hola @56911111111, bienvenido a Pruebas (12)");
  });

  it("acepta las variantes en inglés", () => {
    const text = renderTemplate("{user} joined {group} with {members}", {
      user: "Ana",
      group: "Club",
      members: 3,
    });
    expect(text).toBe("Ana joined Club with 3");
  });

  it("reemplaza todas las apariciones", () => {
    const text = renderTemplate("{user} y {user}", { user: "Luis", group: "G", members: 1 });
    expect(text).toBe("Luis y Luis");
  });

  it("usa los textos por defecto configurados en el entorno", () => {
    expect(defaultWelcome).toBe(config.defaultWelcome);
    expect(defaultFarewell).toBe(config.defaultFarewell);
  });
});

describe("schedule", () => {
  it("parsea HH:MM", () => {
    expect(parseTime("00:00")).toBe(0);
    expect(parseTime("23:30")).toBe(23 * 60 + 30);
    expect(parseTime(" 08:05 ")).toBe(8 * 60 + 5);
  });

  it("rechaza horas inválidas", () => {
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("8:00")).toBeNull();
    expect(parseTime("23:60")).toBeNull();
    expect(parseTime("noche")).toBeNull();
  });

  it("calcula los minutos del día", () => {
    expect(minutesOfDay(new Date(2026, 0, 1, 22, 15))).toBe(22 * 60 + 15);
  });

  it("cierra de noche cuando el rango cruza medianoche", () => {
    // cierra 23:00, abre 08:00
    expect(isClosedAt(parseTime("23:00")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(true);
    expect(isClosedAt(parseTime("23:30")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(true);
    expect(isClosedAt(parseTime("03:00")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(true);
    expect(isClosedAt(parseTime("07:59")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(true);
    expect(isClosedAt(parseTime("08:00")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(false);
    expect(isClosedAt(parseTime("12:00")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(false);
    expect(isClosedAt(parseTime("22:59")!, parseTime("23:00")!, parseTime("08:00")!)).toBe(false);
  });

  it("funciona dentro del mismo día", () => {
    // cierra 14:00, abre 16:00
    expect(isClosedAt(parseTime("14:00")!, parseTime("14:00")!, parseTime("16:00")!)).toBe(true);
    expect(isClosedAt(parseTime("15:00")!, parseTime("14:00")!, parseTime("16:00")!)).toBe(true);
    expect(isClosedAt(parseTime("16:00")!, parseTime("14:00")!, parseTime("16:00")!)).toBe(false);
    expect(isClosedAt(parseTime("09:00")!, parseTime("14:00")!, parseTime("16:00")!)).toBe(false);
  });

  it("no cierra si las horas son iguales", () => {
    expect(isClosedAt(600, 600, 600)).toBe(false);
  });
});

describe("nextScheduleAction", () => {
  const night = { close: "23:00", open: "08:00" };

  it("cierra la primera vez que entra en la ventana", () => {
    expect(nextScheduleAction(night, 23 * 60, undefined)).toBe("close");
  });

  it("no repite el cierre si ya estaba cerrado", () => {
    expect(nextScheduleAction(night, 23 * 60 + 10, "closed")).toBeNull();
  });

  it("abre cuando pasa la hora de apertura", () => {
    expect(nextScheduleAction(night, 8 * 60, "closed")).toBe("open");
  });

  it("no repite la apertura", () => {
    expect(nextScheduleAction(night, 12 * 60, "open")).toBeNull();
  });

  it("ignora horarios inválidos", () => {
    expect(nextScheduleAction({ close: "99:99", open: "08:00" }, 600, undefined)).toBeNull();
    expect(nextScheduleAction({ close: "08:00", open: "08:00" }, 600, undefined)).toBeNull();
  });
});
