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
import { ping } from "./ping.js";
import { status } from "./status.js";

export const commands: readonly Command[] = [
  menu,
  ping,
  status,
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
];
