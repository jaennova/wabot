import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface GroupSettings {
  welcome: boolean;
  antilink: boolean;
  /** userId -> cantidad de advertencias */
  warnings: Record<string, number>;
}

const emptyGroup = (): GroupSettings => ({ welcome: false, antilink: false, warnings: {} });

interface FileShape {
  groups?: Record<string, Partial<GroupSettings>>;
}

/**
 * Configuración por grupo en un JSON chico. Se escribe con debounce y
 * rename atómico: si el proceso muere a mitad de escritura, el archivo
 * anterior queda intacto.
 */
export class Store {
  private readonly groups = new Map<string, GroupSettings>();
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
        this.groups.set(jid, { ...emptyGroup(), ...value, warnings: { ...value.warnings } });
      }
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

  async updateGroup(jid: string, patch: Partial<GroupSettings>): Promise<GroupSettings> {
    const next = { ...this.group(jid), ...patch };
    this.groups.set(jid, next);
    this.scheduleFlush();
    return next;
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
    await mkdir(this.dir, { recursive: true });
    await writeFile(tmp, JSON.stringify({ groups: Object.fromEntries(this.groups) }, null, 2), "utf8");
    await rename(tmp, this.path);
  }
}
