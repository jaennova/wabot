export interface TemplateData {
  user: string;
  group: string;
  members: number;
}

export const defaultWelcome = "Bienvenido {user} a *{group}*.";
export const defaultFarewell = "{user} salió del grupo.";

/** Reemplaza {user}, {grupo}/{group} y {miembros}/{members}. */
export function renderTemplate(template: string, data: TemplateData): string {
  return template
    .replaceAll("{user}", data.user)
    .replaceAll("{grupo}", data.group)
    .replaceAll("{group}", data.group)
    .replaceAll("{miembros}", String(data.members))
    .replaceAll("{members}", String(data.members));
}
