// A project role's icon (#534): the drawing `.hecaton/roles/<name>.svg`, next
// to its role file (docs/wiki/icons-and-emblems.md). The file comes from a
// repo, so it is never shown as it is. A small XML reader keeps simple shapes
// only, with their geometry and a paint, and drops everything else: scripts,
// links, images, styles, text and filters never reach the window, which draws
// the kept shapes from data, as it draws every emblem (docs/wiki/security.md).
// Pure, but for `readDrawingFile`.

import { open, type FileHandle } from 'node:fs/promises'
import {
  EMBLEM_COLOURS,
  type Emblem,
  type EmblemPaint,
  type EmblemShape
} from '../../shared/emblems'

/** The largest drawing read, in bytes. A larger one is not read at all. */
export const DRAWING_MAX_BYTES = 64 * 1024

/** The width and height of a drawing's view box: the size every emblem is drawn in. */
const DRAWING_SIZE = 48

/** How deep elements may nest in a drawing, so a deeper one cannot exhaust the reader. */
const DRAWING_MAX_DEPTH = 32

/** A project role's drawing as read: the emblem it draws, or why the role shows its letter. */
export type DrawingRead = { ok: true; drawing: Emblem } | { ok: false; reason: string }

/** A role's own drawing, which only a project role with a drawing it can read has (#534). */
export function ownDrawing(role: { icon?: DrawingRead } | undefined): Emblem | undefined {
  return role?.icon?.ok ? role.icon.drawing : undefined
}

/** The drawing next to a role file: `game-dev.md` has `game-dev.svg`. */
export function drawingFile(roleFile: string): string {
  return `${roleFile.replace(/\.md$/, '')}.svg`
}

/**
 * Reads at most one byte more than `DRAWING_MAX_BYTES` of a drawing, so a
 * large file is told apart without reading it whole. Null when there is no
 * such file. A file that cannot be read gives no bytes, which cannot be read
 * as a drawing either.
 */
export async function readDrawingFile(path: string): Promise<Uint8Array | null> {
  let handle: FileHandle
  try {
    handle = await open(path, 'r')
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : new Uint8Array()
  }
  try {
    const buffer = new Uint8Array(DRAWING_MAX_BYTES + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null)
      if (bytesRead === 0) break
      length += bytesRead
    }
    return buffer.subarray(0, length)
  } catch {
    return new Uint8Array()
  } finally {
    await handle.close()
  }
}

/**
 * A project role's drawing from the bytes of its file (#534), or null when
 * there is none, as `readDrawingFile` gives them. `file` is the drawing's
 * name, such as `game-dev.svg`, which a reason starts with. It keeps the
 * shapes `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and
 * `polygon`, in groups `g`, each as a path with its paints, and turns every
 * colour into the nearest of the emblem's cream, gold and purple. Every other
 * element is dropped with what it holds, and every other attribute too.
 */
export function readDrawing(bytes: Uint8Array | null, file: string): DrawingRead {
  const letter = (why: string): DrawingRead => ({
    ok: false,
    reason: `${why}, so the role shows its letter.`
  })
  if (bytes === null) return letter(`There is no ${file}`)
  if (bytes.length > DRAWING_MAX_BYTES) return letter(`${file} is larger than 64 KB`)
  let root: XmlElement
  try {
    root = parseXml(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch (error) {
    const why = error instanceof XmlError ? error.message : 'it is not UTF-8 text'
    return { ok: false, reason: `${file} cannot be read: ${why}. The role shows its letter.` }
  }
  if (root.name !== 'svg') {
    return {
      ok: false,
      reason: `${file} cannot be read: it holds <${root.name}>, not <svg>. The role shows its letter.`
    }
  }
  const viewBox = numbers(root.attributes.get('viewBox'))
  if (viewBox?.length !== 4 || viewBox[2] !== DRAWING_SIZE || viewBox[3] !== DRAWING_SIZE) {
    return letter(`${file} is not 48 by 48`)
  }
  const charge = shapesIn(root, paintsOf(root, ROOT_PAINTS), [])
  if (charge.length === 0) return letter(`${file} has no shape the app can draw`)
  return { ok: true, drawing: { viewBox: viewBox.join(' '), charge } }
}

// The XML reader. It reads elements and their quoted attributes, and skips
// the declaration, comments, CDATA, a DOCTYPE and text. It expands no entity,
// so a DOCTYPE's own entities are never read.

interface XmlElement {
  name: string
  attributes: Map<string, string>
  children: XmlElement[]
}

/** Why a drawing cannot be read as XML, said after "cannot be read: ". */
class XmlError extends Error {}

const NAME = /[A-Za-z_][\w.:-]*/y
const ATTRIBUTE = /\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y
const TAG_END = /\s*(\/?)>/y

/** The one element at the top of an XML text, with all it holds. */
function parseXml(text: string): XmlElement {
  const open: XmlElement[] = []
  let root: XmlElement | null = null
  let at = text.startsWith('\uFEFF') ? 1 : 0
  /** Skips to just after `end`, which must come. */
  const skipPast = (end: string, what: string): void => {
    const found = text.indexOf(end, at)
    if (found === -1) throw new XmlError(`${what} is not closed`)
    at = found + end.length
  }
  while (at < text.length) {
    const next = text.indexOf('<', at)
    if (next === -1) break
    at = next
    if (text.startsWith('<?', at)) skipPast('?>', 'a declaration')
    else if (text.startsWith('<!--', at)) skipPast('-->', 'a comment')
    else if (text.startsWith('<![CDATA[', at)) skipPast(']]>', 'a CDATA section')
    else if (text.startsWith('<!DOCTYPE', at)) {
      const subset = text.indexOf('[', at)
      const end = text.indexOf('>', at)
      if (subset !== -1 && subset < end) {
        at = subset
        skipPast(']', 'a DOCTYPE')
      }
      skipPast('>', 'a DOCTYPE')
    } else if (text.startsWith('</', at)) {
      at += 2
      const name = match(NAME, text, at)
      const closed = open.pop()
      if (!name || !closed) throw new XmlError('it closes an element it never opened')
      if (name[0] !== closed.name) {
        throw new XmlError(`<${closed.name}> is closed by </${name[0]}>`)
      }
      at += name[0].length
      skipPast('>', `</${name[0]}`)
    } else {
      at += 1
      const name = match(NAME, text, at)
      if (!name) throw new XmlError('it has a "<" that starts no element')
      at += name[0].length
      const element: XmlElement = { name: name[0], attributes: new Map(), children: [] }
      for (let attribute = match(ATTRIBUTE, text, at); attribute;) {
        element.attributes.set(attribute[1] ?? '', attribute[2] ?? attribute[3] ?? '')
        at += attribute[0].length
        attribute = match(ATTRIBUTE, text, at)
      }
      const end = match(TAG_END, text, at)
      if (!end) throw new XmlError(`<${element.name}> has an attribute that cannot be read`)
      at += end[0].length
      const parent = open.at(-1)
      if (parent) parent.children.push(element)
      else if (root) throw new XmlError('it has more than one element at the top')
      else root = element
      if (end[1] !== '/') open.push(element)
      if (open.length > DRAWING_MAX_DEPTH) {
        throw new XmlError(`it nests elements more than ${DRAWING_MAX_DEPTH} deep`)
      }
    }
  }
  const unclosed = open.at(-1)
  if (unclosed) throw new XmlError(`<${unclosed.name}> is not closed`)
  if (!root) throw new XmlError('it has no element')
  return root
}

function match(pattern: RegExp, text: string, at: number): RegExpExecArray | null {
  pattern.lastIndex = at
  return pattern.exec(text)
}

// The shapes kept.

/** The paints a shape gets from its own attributes and its groups'. */
interface Paints {
  /** Undefined for none. */
  fill: EmblemPaint | undefined
  stroke: EmblemPaint | undefined
  width: number
  evenodd: boolean
}

/** SVG's own: a black fill, which is nearest the purple, and no line. */
const ROOT_PAINTS: Paints = { fill: 'ink', stroke: undefined, width: 1, evenodd: false }

/** The kept shapes in an element, in the order they are drawn, with its group's transforms. */
function shapesIn(parent: XmlElement, paints: Paints, transforms: string[]): EmblemShape[] {
  return parent.children.flatMap((element) => {
    const own = transformOf(element)
    if (own === null) return []
    const moved = own === '' ? transforms : [...transforms, own]
    const inherited = paintsOf(element, paints)
    if (element.name === 'g') return shapesIn(element, inherited, moved)
    const d = geometry(element)
    return d === null ? [] : shape(d, inherited, moved)
  })
}

/** A kept shape with its paints, or none when it has neither a fill nor a line. */
function shape(d: string, paints: Paints, transforms: string[]): EmblemShape[] {
  const drawn: EmblemShape = { d }
  if (paints.fill) drawn.fill = paints.fill
  if (paints.stroke && paints.width > 0) drawn.line = { paint: paints.stroke, width: paints.width }
  if (!drawn.fill && !drawn.line) return []
  if (paints.evenodd && drawn.fill) drawn.fillRule = 'evenodd'
  if (transforms.length > 0) drawn.transform = transforms.join(' ')
  return [drawn]
}

/** An element's paints: its own attributes, else its group's. */
function paintsOf(element: XmlElement, inherited: Paints): Paints {
  const fill = element.attributes.get('fill')
  const stroke = element.attributes.get('stroke')
  const width = number(element.attributes.get('stroke-width'))
  const rule = element.attributes.get('fill-rule')?.trim()
  return {
    fill: fill === undefined || fill.trim() === 'inherit' ? inherited.fill : paintOf(fill),
    stroke:
      stroke === undefined || stroke.trim() === 'inherit' ? inherited.stroke : paintOf(stroke),
    width: width !== null && width >= 0 ? Math.min(width, DRAWING_SIZE) : inherited.width,
    evenodd: rule === 'evenodd' ? true : rule === 'nonzero' ? false : inherited.evenodd
  }
}

/** A shape's geometry as path data, or null for an element that is not a shape or cannot be drawn. */
function geometry(element: XmlElement): string | null {
  const get = (name: string): number | null => number(element.attributes.get(name))
  const at = (name: string): number => get(name) ?? 0
  switch (element.name) {
    case 'path': {
      const d = element.attributes.get('d')?.trim() ?? ''
      return PATH_DATA.test(d) ? d.replace(/\s+/g, ' ') : null
    }
    case 'circle': {
      const r = get('r')
      return r !== null && r > 0 ? ellipse(at('cx'), at('cy'), r, r) : null
    }
    case 'ellipse': {
      const rx = get('rx')
      const ry = get('ry')
      return rx !== null && ry !== null && rx > 0 && ry > 0
        ? ellipse(at('cx'), at('cy'), rx, ry)
        : null
    }
    case 'rect': {
      const width = get('width')
      const height = get('height')
      if (width === null || height === null || width <= 0 || height <= 0) return null
      return rect(at('x'), at('y'), width, height, get('rx'), get('ry'))
    }
    case 'line':
      return `M${at('x1')} ${at('y1')}L${at('x2')} ${at('y2')}`
    case 'polyline':
    case 'polygon': {
      const points = numbers(element.attributes.get('points'))
      if (!points || points.length < 4 || points.length % 2 !== 0) return null
      const pairs = []
      for (let index = 0; index < points.length; index += 2) {
        pairs.push(`${points[index]} ${points[index + 1]}`)
      }
      return `M${pairs.join('L')}${element.name === 'polygon' ? 'z' : ''}`
    }
    default:
      return null
  }
}

/** Path data: commands and numbers only, starting with a move. */
const PATH_DATA = /^[Mm][\sMmZzLlHhVvCcSsQqTtAa\d.eE,+-]*$/

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`
}

/** A rectangle, its corners rounded as SVG rounds them: one radius gives both, each at most half a side. */
function rect(
  x: number,
  y: number,
  width: number,
  height: number,
  rx: number | null,
  ry: number | null
): string {
  const across = Math.min(Math.max(rx ?? ry ?? 0, 0), width / 2)
  const down = Math.min(Math.max(ry ?? rx ?? 0, 0), height / 2)
  if (across === 0 || down === 0) return `M${x} ${y}h${width}v${height}h${-width}z`
  const corner = (dx: number, dy: number): string => `a${across} ${down} 0 0 1 ${dx} ${dy}`
  return [
    `M${x + across} ${y}h${width - across * 2}`,
    corner(across, down),
    `v${height - down * 2}`,
    corner(-across, down),
    `h${-(width - across * 2)}`,
    corner(-across, -down),
    `v${-(height - down * 2)}`,
    corner(across, -down),
    'z'
  ].join('')
}

/** The transform functions SVG has, with how many numbers each takes. */
const TRANSFORMS: ReadonlyMap<string, readonly number[]> = new Map([
  ['matrix', [6]],
  ['translate', [1, 2]],
  ['scale', [1, 2]],
  ['rotate', [1, 3]],
  ['skewX', [1]],
  ['skewY', [1]]
])
const TRANSFORM = /\s*(?:,\s*)?([A-Za-z]+)\s*\(([^()]*)\)/y

/**
 * An element's transform, written again from the numbers read, such as
 * `rotate(45 24 24)`. Empty for none; null for one that cannot be read, whose
 * element is then dropped, since its shapes would be drawn in the wrong place.
 */
function transformOf(element: XmlElement): string | null {
  const text = element.attributes.get('transform')?.trim()
  if (!text) return ''
  const functions: string[] = []
  let at = 0
  while (at < text.length) {
    const found = match(TRANSFORM, text, at)
    const name = found?.[1] ?? ''
    const args = numbers(found?.[2])
    if (!found || !args || !TRANSFORMS.get(name)?.includes(args.length)) return null
    functions.push(`${name}(${args.join(' ')})`)
    at += found[0].length
  }
  return functions.join(' ')
}

// Numbers and colours.

// Each part can match in one way only, so a long run of digits is read in one pass.
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

/** A plain number, or one in px. Null for anything else, a percentage too. */
function number(text: string | undefined): number | null {
  const plain = text?.trim().replace(/px$/, '')
  if (!plain || !NUMBER.test(plain)) return null
  const value = Number(plain)
  return Number.isFinite(value) ? value : null
}

/** A list of numbers split by spaces and commas, or null when one is not a number. */
function numbers(text: string | undefined): number[] | null {
  const parts = text?.trim().split(/[\s,]+/) ?? []
  if (parts.length === 0 || parts[0] === '') return null
  const values = parts.map((part) => (NUMBER.test(part) ? Number(part) : NaN))
  return values.every(Number.isFinite) ? values : null
}

type Rgb = readonly [number, number, number]

/** CSS's sixteen basic colour names. */
const NAMED: ReadonlyMap<string, string> = new Map([
  ['black', '#000000'],
  ['silver', '#c0c0c0'],
  ['gray', '#808080'],
  ['white', '#ffffff'],
  ['maroon', '#800000'],
  ['red', '#ff0000'],
  ['purple', '#800080'],
  ['fuchsia', '#ff00ff'],
  ['green', '#008000'],
  ['lime', '#00ff00'],
  ['olive', '#808000'],
  ['yellow', '#ffff00'],
  ['navy', '#000080'],
  ['blue', '#0000ff'],
  ['teal', '#008080'],
  ['aqua', '#00ffff']
])

const PAINTS = Object.entries(EMBLEM_COLOURS).map(
  ([paint, hex]) => [paint as EmblemPaint, rgbOf(hex) ?? rgb([0, 0, 0])] as const
)

/**
 * A colour as the nearest of the emblem's cream, gold and purple. Undefined
 * for `none`, a colour with no opacity, and one it cannot read, such as a
 * gradient's `url(...)`: that part of the shape is not drawn.
 */
function paintOf(text: string): EmblemPaint | undefined {
  const rgb = rgbOf(text.trim().toLowerCase())
  if (!rgb) return undefined
  const distance = (other: Rgb): number =>
    (rgb[0] - other[0]) ** 2 + (rgb[1] - other[1]) ** 2 + (rgb[2] - other[2]) ** 2
  return PAINTS.reduce((best, next) => (distance(next[1]) < distance(best[1]) ? next : best))[0]
}

/** A colour's red, green and blue, 0 to 255: hex, `rgb()`, `rgba()` or a basic name. */
function rgbOf(text: string): Rgb | null {
  const hex = NAMED.get(text) ?? text
  const short = /^#([\da-f])([\da-f])([\da-f])([\da-f])?$/.exec(hex)
  if (short) {
    if (short[4] === '0') return null
    return rgb(short.slice(1, 4).map((digit) => parseInt(`${digit}${digit}`, 16)))
  }
  const long = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/.exec(hex)
  if (long) {
    if (long[4] === '00') return null
    return rgb(long.slice(1, 4).map((pair) => parseInt(pair, 16)))
  }
  const functional = /^rgba?\(([^()]*)\)$/.exec(text)
  if (!functional) return null
  const parts = (functional[1] ?? '').split(/[\s,/]+/).filter((part) => part !== '')
  if (parts.length !== 3 && parts.length !== 4) return null
  const channels = parts.slice(0, 3).map(channel)
  const alpha = parts[3] === undefined ? 1 : alphaOf(parts[3])
  if (channels.some((value) => value === null) || alpha === null || alpha === 0) return null
  return rgb(channels.map((value) => value ?? 0))
}

function rgb(values: readonly number[]): Rgb {
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0]
}

/** One of `rgb()`'s channels, a number to 255 or a percentage, as 0 to 255. */
function channel(text: string): number | null {
  const percent = text.endsWith('%')
  const value = number(percent ? text.slice(0, -1) : text)
  if (value === null) return null
  return Math.min(255, Math.max(0, percent ? (value * 255) / 100 : value))
}

function alphaOf(text: string): number | null {
  const percent = text.endsWith('%')
  const value = number(percent ? text.slice(0, -1) : text)
  return value === null ? null : percent ? value / 100 : value
}
