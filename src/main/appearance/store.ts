// The window's appearance (#157, design section 16): System, Light or Dark,
// chosen in View > Appearance. System follows the Mac. One choice for the
// whole app, not per project, kept in appearance.json (design section 6),
// written atomically; an unreadable file is set aside.

import { z } from 'zod'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'

/** What View > Appearance offers, in its order. */
export const APPEARANCES = ['system', 'light', 'dark'] as const

export type Appearance = (typeof APPEARANCES)[number]

/** With nothing saved the app follows the Mac. */
export const DEFAULT_APPEARANCE: Appearance = 'system'

const fileSchema = z.object({ version: z.literal(1), appearance: z.enum(APPEARANCES) })

/** appearance.json as it is saved. */
export type AppearanceFile = z.infer<typeof fileSchema>

/** What appearance.json holds for a choice. */
export function savedFile(appearance: Appearance): AppearanceFile {
  return { version: 1, appearance }
}

export class AppearanceStore {
  private chosen: Appearance = DEFAULT_APPEARANCE
  private writes: Promise<void> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** Reads appearance.json. A missing file is System. */
  async load(): Promise<Appearance> {
    const saved = await readJsonOrSetAside(
      this.file,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.report
    )
    this.chosen = saved?.appearance ?? DEFAULT_APPEARANCE
    return this.chosen
  }

  appearance(): Appearance {
    return this.chosen
  }

  /** Keeps a new choice and writes it. Returns what was kept. */
  async set(appearance: Appearance): Promise<Appearance> {
    this.chosen = appearance
    const data = `${JSON.stringify(savedFile(appearance), null, 2)}\n`
    // Writes happen one after another, so the last one asked for is what stays.
    const write = this.writes.then(() => writePrivateFile(this.file, data))
    this.writes = write.catch(() => {})
    await write
    return this.chosen
  }
}
