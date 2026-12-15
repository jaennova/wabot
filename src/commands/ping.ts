import type { Command } from "../types.js";

export const ping: Command = {
  name: "ping",
  english: "ping",
  short: ["p"],
  description: "Verifica que el bot esté respondiendo",
  category: "info",
  run: async ({ reply }) => {
    await reply("pong");
  },
};
