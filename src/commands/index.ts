import type { Command } from "../types.js";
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
import { status } from "./status.js";

export const commands: readonly Command[] = [
  menu,
  ping,
  status,
  mode,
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
