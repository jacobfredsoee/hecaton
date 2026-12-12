// The window's layout (#75, design section 16): the chosen widths of the
// agents pane and the issue list. One layout for the whole app, not one per
// project, in layout.json, written atomically; an unreadable file is set aside.

import { z } from 'zod'
import { DEFAULT_PANE_WIDTHS, clampPaneWidth, type PaneWidths } from '../../shared/layout'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'

// Any number is read and then kept within the limits, so a file written when
// the limits were different still loads.
const fileSchema = z.object({
  version: z.literal(1),
  paneWidths: z.object({ agents: z.number(), issues: z.number() })
})

export class LayoutStore {
  private widths: PaneWidths = { ...DEFAULT_PANE_WIDTHS }
  private writes: Promise<void> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** Reads layout.json. A missing file is the default layout. */
  async load(): Promise<PaneWidths> {
    const file = await readJsonOrSetAside(
      this.file,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.report
    )
    if (file) this.widths = clampWidths(file.paneWidths)
    return this.paneWidths()
  }

  paneWidths(): PaneWidths {
    return { ...this.widths }
  }

  /** Keeps new widths, within the limits, and writes them. Returns what was kept. */
  async setPaneWidths(widths: PaneWidths): Promise<PaneWidths> {
    this.widths = clampWidths(widths)
    const data = `${JSON.stringify({ version: 1, paneWidths: this.widths }, null, 2)}\n`
    // Writes happen one after another, so the last one asked for is what stays.
    const write = this.writes.then(() => writePrivateFile(this.file, data))
    this.writes = write.catch(() => {})
    await write
    return this.paneWidths()
  }
}

function clampWidths(widths: PaneWidths): PaneWidths {
  return {
    agents: clampPaneWidth('agents', widths.agents),
    issues: clampPaneWidth('issues', widths.issues)
  }
}
