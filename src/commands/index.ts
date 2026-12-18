import type { Command } from "../types.js";
import { ai } from "./ai.js";
import { audio, video } from "./downloads.js";
import {
  add,
  close,
  del,
  demote,
  info,
  kick,
  link,
  open,
  promote,
  setDescription,
  setName,
} from "./groups.js";
import { menu } from "./menu.js";
import {
  antibadword,
  anticall,
  antiflood,
  antilink,
  badword,
  mode,
  unwarn,
  warn,
  warnLimit,
  warns,
} from "./moderation.js";
import { ping } from "./ping.js";
import { defineCommands } from "./registry.js";
import { status } from "./status.js";
import { attp, pack, sticker, stickerWithAudio, take, toImg } from "./stickers.js";
import { alerts, logs, poll, qr, reminder, stats, translate, weather } from "./util.js";
import { farewell, rules, schedule, welcome } from "./welcome.js";

/**
 * Registro manual de comandos.
 *
 * Para agregar uno: importalo arriba y sumalo al array de su categoría.
 * Para quitarlo: borra la línea del array (y el import si ya no se usa).
 * Para cambiarlo: edita el objeto en su archivo de `src/commands/`.
 *
 * La categoría del array tiene que coincidir con `command.category`; si no,
 * `defineCommands` lanza al arrancar. Lo mismo con alias duplicados.
 */
const infoCommands: readonly Command[] = [menu, ping, status, mode, alerts];

const groupCommands: readonly Command[] = [
  kick,
  promote,
  demote,
  add,
  del,
  close,
  open,
  info,
  link,
  setName,
  setDescription,
  welcome,
  farewell,
  rules,
  schedule,
];

const moderationCommands: readonly Command[] = [
  antilink,
  antiflood,
  antibadword,
  badword,
  warn,
  unwarn,
  warns,
  warnLimit,
  anticall,
];

const stickerCommands: readonly Command[] = [sticker, stickerWithAudio, take, toImg, attp, pack];

const utilityCommands: readonly Command[] = [
  reminder,
  stats,
  logs,
  qr,
  weather,
  translate,
  poll,
  video,
  audio,
  ai,
];

export const commands: readonly Command[] = defineCommands({
  info: infoCommands,
  grupo: groupCommands,
  moderacion: moderationCommands,
  stickers: stickerCommands,
  utilidad: utilityCommands,
});
