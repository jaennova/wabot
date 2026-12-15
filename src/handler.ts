import type { GroupMetadata, WAMessage, WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupMetadata } from "./groups.js";
import { expandIdentities } from "./identity.js";
import { formatUser, isGroupJid, senderIds, textOf } from "./jid.js";
import type { Logger } from "./logger.js";
import { checkAccess, isGroupAdmin, isOwner } from "./permissions.js";
import { findCommand, parseCommand } from "./router.js";
import type { Command, PermissionState } from "./types.js";

export interface HandleInput {
  sock: WASocket;
  msg: WAMessage;
  commands: readonly Command[];
  prefixes: readonly string[];
  ownerNumber: string;
  log: Logger;
}

function describe(group: GroupMetadata | undefined): string {
  if (!group) return "sin metadata";
  return group.participants
    .slice(0, 5)
    .map((p) => `${p.id}|${p.lid ?? "-"}|${p.phoneNumber ?? "-"}|${p.admin ?? "-"}`)
    .join(" ");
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
  const ids = await expandIdentities(sock, senderIds(msg));
  const botIds = await expandIdentities(
    sock,
    [sock.user?.id, sock.user?.lid].filter((value): value is string => typeof value === "string"),
  );

  const evaluate = (group: GroupMetadata | undefined): PermissionState => ({
    isGroup,
    owner: isOwner(ids, ownerNumber),
    admin: isGroupAdmin(group, ids),
    botAdmin: isGroupAdmin(group, botIds),
  });

  let group = isGroup ? await groupMetadata(sock, jid) : undefined;
  let permission = evaluate(group);
  let denial = checkAccess(command, permission);

  // La metadata puede estar vieja (el admin se ascendió hace un segundo) o
  // venir con otro formato de identidad. Si el comando depende de ser admin,
  // refrescamos una vez antes de negar.
  if (denial && isGroup && (command.adminOnly || command.botAdmin)) {
    group = await groupMetadata(sock, jid, true);
    permission = evaluate(group);
    denial = checkAccess(command, permission);
  }

  const reply = (body: string) => sock.sendMessage(jid, { text: body }, { quoted: msg });
  const user = formatUser(ids);

  if (denial) {
    if (command.adminOnly || command.botAdmin) {
      audit({
        kind: "denied",
        command: command.name,
        user,
        chat: jid,
        reason: denial,
        admin: permission.admin,
        botAdmin: permission.botAdmin,
      });
      log.warn(
        `denegado ${command.name} en ${jid} | sender=${[...ids].join(",")} | bot=${[...botIds].join(",")} ` +
          `| admin=${permission.admin} botAdmin=${permission.botAdmin} | ${describe(group)}`,
      );
    }
    await reply(denial);
    return;
  }

  const prefix = prefixes.find((candidate) => text.trim().startsWith(candidate)) ?? prefixes[0] ?? ".";

  audit({
    kind: "command",
    command: command.name,
    user,
    chat: jid,
    ...(parsed.args.length > 0 ? { args: parsed.args.join(" ") } : {}),
  });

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
      log: (message, data) =>
        audit({ kind: "action", command: command.name, user, chat: jid, message, ...data }),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    audit({ kind: "error", command: command.name, user, chat: jid, reason });
    await reply(`No pude completar ${command.name}. Revisá el log.`);
  }
}
