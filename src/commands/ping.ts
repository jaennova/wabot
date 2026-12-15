import type { Command } from "../types.js";

export const ping: Command = {
  name: "ping",
  description: "Verifica que el bot esté respondiendo",
  category: "info",
  run: async ({ reply }) => {
    const started = Date.now();
    await reply("pong");
    // No hay forma de medir el viaje real de WhatsApp desde acá;
    // esto mide lo que tarda el envío en salir, que es suficiente para ver salud.
    console.log(`[ping] ${Date.now() - started}ms`);
  },
};
