import type { GroupMetadata, WAMessage, WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupLog, groupMetadata } from "./groups.js";
import { expandIdentities } from "./identity.js";
import { formatUser, isGroupJid, senderIds, textOf } from "./jid.js";
import type { Logger } from "./logger.js";
import { moderate } from "./moderation.js";
import { checkAccess, isGroupAdmin, isOwner } from "./permissions.js";
import { findCommand, parseCommand } from "./router.js";
import type { Store } from "./store.js";
import type { Command, PermissionState } from "./types.js";

export interface HandleInput {
  sock: WASocket;
  msg: WAMessage;
  commands: readonly Command[];
  prefixes: readonly string[];
  ownerNumber: string;
  store: Store;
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
  const { sock, msg, commands, prefixes, ownerNumber, store, log } = input;

  const jid = msg.key.remoteJid;
  if (!jid || msg.key.fromMe) return;

  const text = textOf(msg);
  if (!text) return;

  const isGroup = isGroupJid(jid);
  const settings = isGroup ? store.group(jid) : undefined;
  const parsed = parseCommand(text, prefixes);
  const command = parsed ? findCommand(commands, parsed.command) : undefined;
  const moderationEnabled = commands.some((command) => command.category === "moderacion");
  const watching = Boolean(
    isGroup && moderationEnabled && settings && (settings.antilink || settings.antiflood || settings.antibadword),
  );

  // Sin comando ni moderación activa no hay nada que hacer: evitamos pedir
  // metadata e identidades en cada mensaje del grupo.
  if (!command && !watching) return;

  const ids = await expandIdentities(sock, senderIds(msg));
  const botIds = await expandIdentities(
    sock,
    [sock.user?.id, sock.user?.lid].filter((value): value is string => typeof value === "string"),
  );
  let group = isGroup ? await groupMetadata(sock, jid) : undefined;
  const reply = (body: string) => sock.sendMessage(jid, { text: body }, { quoted: msg });
  const user = formatUser(ids);

  const evaluate = (metadata: GroupMetadata | undefined): PermissionState => ({
    isGroup,
    owner: isOwner(ids, ownerNumber),
    admin: isGroupAdmin(metadata, ids),
    botAdmin: isGroupAdmin(metadata, botIds),
  });

  let permission = evaluate(group);

  if (watching && group && settings) {
    const handled = await moderate({
      sock,
      msg,
      jid,
      text,
      group,
      ids,
      botIds,
      ownerNumber,
      settings,
      store,
      log,
    });
    if (handled) return;
  }

  if (!command || !parsed) return;

  const mode = store.global().mode;
  if (mode === "private" && !permission.owner) {
    audit({ kind: "denied", command: command.name, user, chat: jid, ...groupLog(group), reason: "modo privado" });
    return;
  }
  if (mode === "admin" && isGroup && !permission.owner && !permission.admin) {
    audit({ kind: "denied", command: command.name, user, chat: jid, ...groupLog(group), reason: "modo admin" });
    return;
  }

  let denial = checkAccess(command, permission);

  // La metadata puede estar vieja (el admin se ascendió hace un segundo) o
  // venir con otro formato de identidad. Si el comando depende de ser admin,
  // refrescamos una vez antes de negar.
  if (denial && isGroup && (command.adminOnly || command.botAdmin)) {
    const refreshed = await groupMetadata(sock, jid, true);
    if (refreshed) group = refreshed;
    permission = evaluate(group);
    denial = checkAccess(command, permission);
  }

  if (denial) {
    if (command.adminOnly || command.botAdmin) {
      audit({
        kind: "denied",
        command: command.name,
        user,
        chat: jid,
        ...groupLog(group),
        reason: denial,
        admin: permission.admin,
        botAdmin: permission.botAdmin,
      });
      log.warn(
        `denegado ${command.name} en ${jid}${group?.subject ? ` (${group.subject})` : ""} | sender=${[...ids].join(",")} | bot=${[...botIds].join(",")} ` +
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
    ...groupLog(group),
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
      store,
      reply,
      log: (message, data) =>
        audit({ kind: "action", command: command.name, user, chat: jid, ...groupLog(group), message, ...data }),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    audit({ kind: "error", command: command.name, user, chat: jid, ...groupLog(group), reason });
    await reply(`No pude completar ${command.name}. Revisa el log.`);
  }
}
