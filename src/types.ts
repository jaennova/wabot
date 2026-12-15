import type { GroupMetadata, WAMessage, WASocket } from "baileys";
import type { Store } from "./store.js";

export type CommandCategory = "info" | "grupo" | "moderacion" | "stickers" | "utilidad";

export interface CommandContext {
  sock: WASocket;
  msg: WAMessage;
  /** JID del chat donde llegó el mensaje (grupo o privado). */
  jid: string;
  /** Identidades posibles del que escribió (jid, lid y teléfono). */
  senderIds: Set<string>;
  isGroup: boolean;
  group?: GroupMetadata;
  text: string;
  args: string[];
  command: string;
  prefix: string;
  commands: readonly Command[];
  store: Store;
  reply: (text: string) => Promise<unknown>;
  /** Deja rastro en el log de acciones (queda en data/actions.log). */
  log: (message: string, data?: Record<string, unknown>) => void;
}

export interface Command {
  /** Nombre canónico, en español. */
  name: string;
  /** Equivalente en inglés. */
  english: string;
  /** Abreviaturas para lo que más se usa. */
  short?: readonly string[];
  description: string;
  usage?: string;
  category: CommandCategory;
  groupOnly?: boolean;
  adminOnly?: boolean;
  /** El bot mismo tiene que ser admin del grupo. */
  botAdmin?: boolean;
  ownerOnly?: boolean;
  run: (ctx: CommandContext) => Promise<void> | void;
}

export interface PermissionState {
  isGroup: boolean;
  owner: boolean;
  admin: boolean;
  botAdmin: boolean;
}
