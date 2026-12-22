// The window's layout (#75, #126, #522, see docs/wiki/terminal-pane.md and
// docs/wiki/projects-and-repos.md): the chosen widths of the agents pane and
// the issue list, the chosen height of the strip under a team agent's
// terminal, and whether the project box is open. One layout for the whole app,
// not one per project, in layout.json, written atomically; an unreadable file
// is set aside.

import { z } from 'zod'
import {
  DEFAULT_PANE_WIDTHS,
  DEFAULT_PROJECT_BOX_OPEN,
  DEFAULT_STRIP_HEIGHT,
  clampPaneWidth,
  clampStripHeight,
  type Layout,
  type PaneWidths
} from '../../shared/layout'
import { jsonFileWriter, readJsonOrSetAside } from '../platform/files'

// Any number is read and then kept within the limits, so a file written when
// the limits were different still loads. A file written before the project box
// could be collapsed has no `projectBoxOpen`: the box is then collapsed, as it
// is when the value is not a boolean, and the widths still load. One written
// before the strip's height could be chosen (#522) has no `stripHeight`: the
// strip then has the default height, as it has when the value is not a number.
const fileSchema = z.object({
  version: z.literal(1),
  paneWidths: z.object({ agents: z.number(), issues: z.number() }),
  stripHeight: z.number().catch(DEFAULT_STRIP_HEIGHT),
  projectBoxOpen: z.boolean().catch(DEFAULT_PROJECT_BOX_OPEN)
})

export class LayoutStore {
  private widths: PaneWidths = { ...DEFAULT_PANE_WIDTHS }
  private strip = DEFAULT_STRIP_HEIGHT
  private boxOpen = DEFAULT_PROJECT_BOX_OPEN
  private readonly writeFile: (value: unknown) => Promise<void>

  constructor(
    private readonly file: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {
    this.writeFile = jsonFileWriter(file)
  }

  /** Reads layout.json. A missing file is the default layout. */
  async load(): Promise<Layout> {
    const file = await readJsonOrSetAside(this.file, fileSchema, this.report)
    if (file) {
      this.widths = clampWidths(file.paneWidths)
      this.strip = clampStripHeight(file.stripHeight)
      this.boxOpen = file.projectBoxOpen
    }
    return this.layout()
  }

  layout(): Layout {
    return {
      paneWidths: this.paneWidths(),
      stripHeight: this.strip,
      projectBoxOpen: this.boxOpen
    }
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

  /** Keeps a new chosen height for the strip, within its limits, and writes it. Returns what was kept. */
  async setStripHeight(height: number): Promise<number> {
    this.strip = clampStripHeight(height)
    await this.write()
    return this.strip
  }

  /** Keeps whether the project box is open, and writes it. Returns what was kept. */
  async setProjectBoxOpen(open: boolean): Promise<boolean> {
    this.boxOpen = open
    await this.write()
    return this.boxOpen
  }

  private write(): Promise<void> {
    return this.writeFile({ version: 1, ...this.layout() })
  }
}

function clampWidths(widths: PaneWidths): PaneWidths {
  return {
    agents: clampPaneWidth('agents', widths.agents),
    issues: clampPaneWidth('issues', widths.issues)
  }
}
