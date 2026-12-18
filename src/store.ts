import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "./config.js";

export interface GroupSettings {
  welcome: boolean;
  welcomeText?: string;
  farewell: boolean;
  farewellText?: string;
  rules?: string;
  /** Hora local del servidor: "HH:MM". */
  schedule?: { close: string; open: string };
  antilink: boolean;
  antiflood: boolean;
  antibadword: boolean;
  badwords: string[];
  warnLimit: number;
  /** userId -> cantidad de advertencias */
  warnings: Record<string, number>;
}

export type BotMode = "public" | "admin" | "private";

export interface GlobalSettings {
  mode: BotMode;
  anticall: boolean;
  /** Avisos por privado al dueño (entradas, moderación, reconexión). */
  alerts: boolean;
}

export interface Reminder {
  id: string;
  chat: string;
  /** Quién lo pidió, para mencionarlo en grupos. */
  user?: string;
  text: string;
  /** Marca de tiempo (ms) en la que hay que enviarlo. */
  at: number;
}

const emptyGroup = (): GroupSettings => ({
  welcome: false,
  farewell: false,
  antilink: false,
  antiflood: false,
  antibadword: false,
  badwords: [],
  warnLimit: config.defaultWarnLimit,
  warnings: {},
});

const emptyGlobal = (): GlobalSettings => ({ mode: "public", anticall: false, alerts: true });

interface FileShape {
  groups?: Record<string, Partial<GroupSettings>>;
  global?: Partial<GlobalSettings>;
  reminders?: Reminder[];
}

/**
 * Configuración en un JSON chico. Se escribe con debounce y rename atómico:
 * si el proceso muere a mitad de escritura, el archivo anterior queda intacto.
 */
export class Store {
  private readonly groups = new Map<string, GroupSettings>();
  private globalSettings: GlobalSettings = emptyGlobal();
  private reminderList: Reminder[] = [];
  private readonly path: string;
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly dir: string) {
    this.path = join(dir, "settings.json");
  }

  async load(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    try {
      const raw = await readFile(this.path, "utf8");
      const data = JSON.parse(raw) as FileShape;
      for (const [jid, value] of Object.entries(data.groups ?? {})) {
        this.groups.set(jid, {
          ...emptyGroup(),
          ...value,
          badwords: [...(value.badwords ?? [])],
          warnings: { ...value.warnings },
        });
      }
      this.globalSettings = { ...emptyGlobal(), ...data.global };
      this.reminderList = Array.isArray(data.reminders)
        ? data.reminders.filter(
            (item): item is Reminder =>
              typeof item?.id === "string" &&
              typeof item.chat === "string" &&
              typeof item.text === "string" &&
              typeof item.at === "number",
          )
        : [];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  group(jid: string): GroupSettings {
    const current = this.groups.get(jid);
    if (current) return current;
    const created = emptyGroup();
    this.groups.set(jid, created);
    return created;
  }

  global(): GlobalSettings {
    return this.globalSettings;
  }

  entries(): [string, GroupSettings][] {
    return [...this.groups.entries()];
  }

  reminders(): readonly Reminder[] {
    return this.reminderList;
  }

  async addReminder(reminder: Reminder): Promise<void> {
    this.reminderList.push(reminder);
    this.scheduleFlush();
  }

  async removeReminder(id: string): Promise<boolean> {
    const before = this.reminderList.length;
    this.reminderList = this.reminderList.filter((reminder) => reminder.id !== id);
    if (this.reminderList.length === before) return false;
    this.scheduleFlush();
    return true;
  }

  async updateGroup(jid: string, patch: Partial<GroupSettings>): Promise<GroupSettings> {
    const next = { ...this.group(jid), ...patch };
    this.groups.set(jid, next);
    this.scheduleFlush();
    return next;
  }

  async updateGlobal(patch: Partial<GlobalSettings>): Promise<GlobalSettings> {
    this.globalSettings = { ...this.globalSettings, ...patch };
    this.scheduleFlush();
    return this.globalSettings;
  }

  async addWarning(jid: string, userId: string, delta = 1): Promise<number> {
    const settings = this.group(jid);
    const total = Math.max(0, (settings.warnings[userId] ?? 0) + delta);
    settings.warnings[userId] = total;
    this.scheduleFlush();
    return total;
  }

  async resetWarnings(jid: string, userId: string): Promise<void> {
    const settings = this.group(jid);
    delete settings.warnings[userId];
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      void this.flush();
    }, 300);
    this.timer.unref();
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }

    const tmp = `${this.path}.tmp`;
    const payload = {
      global: this.globalSettings,
      groups: Object.fromEntries(this.groups),
      reminders: this.reminderList,
    };
    await mkdir(this.dir, { recursive: true });
    await writeFile(tmp, JSON.stringify(payload, null, 2), "utf8");
    await rename(tmp, this.path);
  }
}
