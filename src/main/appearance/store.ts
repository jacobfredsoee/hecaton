// The window's appearance (#157, #163, see docs/wiki/colours-and-themes.md):
// System, Light or Dark, chosen in View > Appearance or with the switch under
// Keep awake. They are one choice, kept here. System follows the Mac. One
// choice for the whole app, not per project, kept in appearance.json (see
// docs/wiki/data-on-disk.md), written atomically; an unreadable file is set
// aside.

import { z } from 'zod'
import { APPEARANCES, DEFAULT_APPEARANCE, type Appearance } from '../../shared/appearance'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'

const fileSchema = z.object({ version: z.literal(1), appearance: z.enum(APPEARANCES) })

/** appearance.json as it is saved. */
export type AppearanceFile = z.infer<typeof fileSchema>

/** What appearance.json holds for a choice. */
export function savedFile(appearance: Appearance): AppearanceFile {
  return { version: 1, appearance }
}

export interface AppearanceStoreOptions {
  /** appearance.json. */
  file: string
  /**
   * Called on every choice, from the menu or the switch, before it is saved:
   * the main process applies it at once, everywhere it shows.
   */
  onChange?(appearance: Appearance): void
  /** Says that the file could not be read and was set aside. */
  report?(message: string): void
}

export class AppearanceStore {
  private chosen: Appearance = DEFAULT_APPEARANCE
  private writes: Promise<void> = Promise.resolve()

  constructor(private readonly options: AppearanceStoreOptions) {}

  /** Reads appearance.json. A missing file is System. */
  async load(): Promise<Appearance> {
    const saved = await readJsonOrSetAside(
      this.options.file,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.options.report ?? ((message) => console.warn(message))
    )
    this.chosen = saved?.appearance ?? DEFAULT_APPEARANCE
    return this.chosen
  }

  appearance(): Appearance {
    return this.chosen
  }

  /**
   * Keeps a new choice, says so, and writes it. Returns what was kept. The
   * choice is said even when it cannot be saved, so what shows is what applies.
   */
  async set(appearance: Appearance): Promise<Appearance> {
    this.chosen = appearance
    this.options.onChange?.(appearance)
    const data = `${JSON.stringify(savedFile(appearance), null, 2)}\n`
    // Writes happen one after another, so the last one asked for is what stays.
    const write = this.writes.then(() => writePrivateFile(this.options.file, data))
    this.writes = write.catch(() => {})
    await write
    return this.chosen
  }
}
