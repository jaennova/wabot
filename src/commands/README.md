# Cómo agregar, cambiar o quitar un comando

Todos los comandos son objetos `Command` (`src/types.ts`). El registro está en
`src/commands/index.ts`, agrupado por categoría. El `ENFOQUE` de `.env`
(`grupos`, `personal` o `empresa`) filtra qué categorías quedan activas; los
comandos se registran igual y la disponibilidad está en
`src/commands/availability.ts`.

```ts
const infoCommands = [menu, ping, status, mode, alerts];
const groupCommands = [kick, promote, ...];
const moderationCommands = [antilink, ...];
const stickerCommands = [sticker, ...];
const utilityCommands = [reminder, ...];
```

## Agregar un comando

1. Abre el archivo de la familia que corresponda (`groups.ts`, `moderation.ts`,
   `stickers.ts`, `util.ts`, `downloads.ts`, `ai.ts`, `welcome.ts`, `menu.ts`,
   `ping.ts`, `status.ts`) o crea uno nuevo, por ejemplo
   `src/commands/encuestas.ts`.
2. Exporta el objeto:

```ts
import type { Command } from "../types.js";

export const miComando: Command = {
  name: "micomando",          // español, obligatorio, sin prefijo
  english: "mycommand",       // inglés, obligatorio
  short: ["mc"],              // abreviaturas, opcional pero recomendado
  description: "Qué hace",    // aparece en el menú
  usage: "<texto>",           // opcional; se muestra en cursiva
  category: "utilidad",       // info | grupo | moderacion | stickers | utilidad
  groupOnly: true,            // solo dentro de grupos
  adminOnly: true,            // requiere ser admin del grupo
  botAdmin: true,             // requiere que el bot sea admin
  ownerOnly: true,            // solo el dueño (OWNER_NUMBER)
  run: async (ctx) => {
    await ctx.reply("hola");
  },
};
```

3. Impórtalo en `src/commands/index.ts` y súmalo al array de **su misma
   categoría**. Si la categoría no coincide, el bot no arranca y el error dice
   cuál es el problema.
4. Ejecuta `npm run check`.

El menú y `assertUniqueCommands` lo toman solos: no hay otra lista que
actualizar.

## Cambiar un comando

Edita el objeto en su archivo. Si cambias `name`, `english` o `short`, revisa que
no choque con otro alias: el arranque falla con `alias duplicado: "x" lo usan A y B`.

## Quitar un comando

Borra su línea del array de `src/commands/index.ts`. Si el archivo queda sin
exports usados, quita también el import. Los alias y el menú se actualizan solos.

## Reglas que se validan al arrancar

- `name`, `english` y `description` no pueden quedar vacíos.
- Ningún alias puede repetirse entre comandos.
- `category` del objeto tiene que coincidir con el array donde está registrado.
- Los alias se buscan sin distinguir mayúsculas.

## Flags de permisos

| Flag | Significado |
| --- | --- |
| `groupOnly` | Solo funciona dentro de un grupo |
| `adminOnly` | Quien escribe debe ser admin del grupo |
| `botAdmin` | El bot debe ser admin (para borrar, expulsar, cambiar ajustes) |
| `ownerOnly` | Solo el número de `OWNER_NUMBER` |

## Contexto disponible en `run`

`ctx.sock`, `ctx.msg`, `ctx.jid`, `ctx.senderIds`, `ctx.isGroup`, `ctx.group`,
`ctx.text`, `ctx.args`, `ctx.command`, `ctx.prefix`, `ctx.commands`, `ctx.store`,
`ctx.reply(texto)` y `ctx.log(mensaje, datos)` (deja rastro en `data/actions.log`).

## Tests

`test/router.test.ts` recorre el registro real y falla si hay alias duplicados.
`test/registry.test.ts` valida categorías, nombres y flags. Si agregas lógica
nueva (parseo, cálculo, formato), suma un test en `test/`.
