import type { WAMessage, WASocket } from "baileys";
import { groupMetadata } from "./groups.js";
import { isGroupJid, senderIds, textOf } from "./jid.js";
import type { Logger } from "./logger.js";
import { checkAccess, isGroupAdmin, isOwner } from "./permissions.js";
import { findCommand, parseCommand } from "./router.js";
import type { Command } from "./types.js";

export interface HandleInput {
  sock: WASocket;
  msg: WAMessage;
  commands: readonly Command[];
  prefixes: readonly string[];
  ownerNumber: string;
  log: Logger;
}

export async function handleMessage(input: HandleInput): Promise<void> {
  const { sock, msg, commands, prefixes, ownerNumber, log } = input;

  const jid = msg.key.remoteJid;
  if (!jid || msg.key.fromMe) return;

  const text = textOf(msg);
  if (!text) return;

  const parsed = parseCommand(text, prefixes);
  if (!parsed) return;

  const command = findCommand(commands, parsed.command);
  if (!command) return;

  const isGroup = isGroupJid(jid);
  const ids = senderIds(msg);
  const group = isGroup ? await groupMetadata(sock, jid) : undefined;
  const botIds = new Set<string>(
    [sock.user?.id, sock.user?.lid].filter((value): value is string => typeof value === "string"),
  );

  const permission = {
    isGroup,
    owner: isOwner(ids, ownerNumber),
    admin: isGroupAdmin(group, ids),
    botAdmin: isGroupAdmin(group, botIds),
  };

  const reply = (body: string) => sock.sendMessage(jid, { text: body }, { quoted: msg });

  const denial = checkAccess(command, permission);
  if (denial) {
    await reply(denial);
    return;
  }

  const prefix = prefixes.find((candidate) => text.trim().startsWith(candidate)) ?? prefixes[0] ?? ".";

  try {
    await command.run({
      sock,
      msg,
      jid,
      senderIds: ids,
      isGroup,
      group,
      text,
      args: parsed.args,
      command: command.name,
      prefix,
      commands,
      reply,
    });
  } catch (error) {
    log.error(`falló ${command.name}:`, error instanceof Error ? error.message : error);
    await reply(`No pude completar ${command.name}. Revisá el log.`);
  }
}
