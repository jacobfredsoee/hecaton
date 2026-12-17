// The window's layout (#75, #126, see docs/wiki/terminal-pane.md and
// docs/wiki/projects-and-repos.md): the chosen widths of the agents pane and
// the issue list, and whether the project box is open. One layout for the
// whole app, not one per project, in layout.json, written atomically; an
// unreadable file is set aside.

import { z } from 'zod'
import {
  DEFAULT_PANE_WIDTHS,
  DEFAULT_PROJECT_BOX_OPEN,
  clampPaneWidth,
  type Layout,
  type PaneWidths
} from '../../shared/layout'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'

// Any number is read and then kept within the limits, so a file written when
// the limits were different still loads. A file written before the project box
// could be collapsed has no `projectBoxOpen`: the box is then collapsed, as it
// is when the value is not a boolean, and the widths still load.
const fileSchema = z.object({
  version: z.literal(1),
  paneWidths: z.object({ agents: z.number(), issues: z.number() }),
  projectBoxOpen: z.boolean().catch(DEFAULT_PROJECT_BOX_OPEN)
})

export class LayoutStore {
  private widths: PaneWidths = { ...DEFAULT_PANE_WIDTHS }
  private boxOpen = DEFAULT_PROJECT_BOX_OPEN
  private writes: Promise<void> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** Reads layout.json. A missing file is the default layout. */
  async load(): Promise<Layout> {
    const file = await readJsonOrSetAside(
      this.file,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.report
    )
    if (file) {
      this.widths = clampWidths(file.paneWidths)
      this.boxOpen = file.projectBoxOpen
    }
    return this.layout()
  }

  layout(): Layout {
    return { paneWidths: this.paneWidths(), projectBoxOpen: this.boxOpen }
  }

  paneWidths(): PaneWidths {
    return { ...this.widths }
  }

  /** Keeps new widths, within the limits, and writes them. Returns what was kept. */
  async setPaneWidths(widths: PaneWidths): Promise<PaneWidths> {
    this.widths = clampWidths(widths)
    await this.write()
    return this.paneWidths()
  }

  /** Keeps whether the project box is open, and writes it. Returns what was kept. */
  async setProjectBoxOpen(open: boolean): Promise<boolean> {
    this.boxOpen = open
    await this.write()
    return this.boxOpen
  }

  private async write(): Promise<void> {
    const data = `${JSON.stringify({ version: 1, ...this.layout() }, null, 2)}\n`
    // Writes happen one after another, so the last one asked for is what stays.
    const write = this.writes.then(() => writePrivateFile(this.file, data))
    this.writes = write.catch(() => {})
    await write
  }
}

function clampWidths(widths: PaneWidths): PaneWidths {
  return {
    agents: clampPaneWidth('agents', widths.agents),
    issues: clampPaneWidth('issues', widths.issues)
  }
}
