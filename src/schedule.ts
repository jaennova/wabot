const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "23:00" -> 1380. Devuelve null si el formato no es HH:MM. */
export function parseTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Indica si el grupo debe estar cerrado a esa hora.
 * Soporta el caso normal (cierra 23:00, abre 08:00 -> cruza medianoche)
 * y el rango dentro del mismo día (cierra 14:00, abre 16:00).
 */
export function isClosedAt(nowMinutes: number, closeMinutes: number, openMinutes: number): boolean {
  if (closeMinutes === openMinutes) return false;
  if (closeMinutes > openMinutes) {
    return nowMinutes >= closeMinutes || nowMinutes < openMinutes;
  }
  return nowMinutes >= closeMinutes && nowMinutes < openMinutes;
}
