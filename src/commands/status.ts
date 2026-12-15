import type { Command } from "../types.js";

const startedAt = Date.now();

function formatUptime(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}

export const status: Command = {
  name: "estado",
  english: "status",
  short: ["st"],
  description: "Muestra el estado del bot",
  category: "info",
  run: async ({ reply, sock, isGroup, group }) => {
    const memory = process.memoryUsage().rss / 1024 / 1024;
    const self = sock.user?.id ?? "desconocido";

    const lines = [
      "*Estado*",
      `• Uptime: ${formatUptime(Date.now() - startedAt)}`,
      `• Memoria: ${memory.toFixed(0)} MB`,
      `• Node: ${process.version}`,
      `• Sesión: ${self.split("@")[0]?.split(":")[0] ?? self}`,
      `• Chat: ${isGroup ? `grupo (${group?.participants.length ?? "?"} miembros)` : "privado"}`,
    ];

    await reply(lines.join("\n"));
  },
};
