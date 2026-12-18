export interface TemplateData {
  user: string;
  group: string;
  members: number;
}

import { config } from "./config.js";

export const defaultWelcome = config.defaultWelcome;
export const defaultFarewell = config.defaultFarewell;

/** Reemplaza {user}, {grupo}/{group} y {miembros}/{members}. */
export function renderTemplate(template: string, data: TemplateData): string {
  return template
    .replaceAll("{user}", data.user)
    .replaceAll("{grupo}", data.group)
    .replaceAll("{group}", data.group)
    .replaceAll("{miembros}", String(data.members))
    .replaceAll("{members}", String(data.members));
}
