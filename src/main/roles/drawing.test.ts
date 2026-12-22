import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import {
  DRAWING_MAX_BYTES,
  drawingFile,
  readDrawing,
  readDrawingFile,
  type DrawingRead
} from './drawing'

/** A drawing in the one view box, holding `body`. */
function svg(
  body: string,
  open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
): string {
  return `${open}${body}</svg>`
}

function read(text: string): DrawingRead {
  return readDrawing(new TextEncoder().encode(text), 'game-dev.svg')
}

/** The shapes kept from a drawing that can be read. */
function kept(text: string) {
  const result = read(text)
  if (!result.ok) throw new Error(result.reason)
  return result.drawing.charge
}

describe('readDrawing (#534)', () => {
  it('keeps every simple shape as a path, in the order it is drawn, in the one view box', () => {
    const result = read(
      svg(
        [
          '<path d="M4 4 L44 4\n L24 40z" fill="#f3eee3"/>',
          '<circle cx="24" cy="24" r="10" fill="#f2b544"/>',
          '<ellipse cx="24" cy="24" rx="12" ry="6" fill="#2d1e49"/>',
          '<rect x="4" y="6" width="40" height="30" fill="#f3eee3"/>',
          '<rect x="4" y="6" width="40" height="30" rx="4" fill="#f3eee3"/>',
          '<line x1="4" y1="4" x2="44" y2="44" stroke="#f2b544" stroke-width="2"/>',
          '<polyline points="4,4 24,10 44,4" fill="none" stroke="#f2b544"/>',
          '<polygon points="24 4, 44 44, 4 44" fill="#f2b544"/>'
        ].join('')
      )
    )
    expect(result).toEqual({
      ok: true,
      drawing: {
        viewBox: '0 0 48 48',
        charge: [
          { d: 'M4 4 L44 4 L24 40z', fill: 'cream' },
          { d: 'M14 24a10 10 0 1 0 20 0a10 10 0 1 0 -20 0z', fill: 'gold' },
          { d: 'M12 24a12 6 0 1 0 24 0a12 6 0 1 0 -24 0z', fill: 'ink' },
          { d: 'M4 6h40v30h-40z', fill: 'cream' },
          {
            d: 'M8 6h32a4 4 0 0 1 4 4v22a4 4 0 0 1 -4 4h-32a4 4 0 0 1 -4 -4v-22a4 4 0 0 1 4 -4z',
            fill: 'cream'
          },
          // A line has no area: its fill is drawn as nothing.
          { d: 'M4 4L44 44', fill: 'ink', line: { paint: 'gold', width: 2 } },
          { d: 'M4 4L24 10L44 4', line: { paint: 'gold', width: 1 } },
          { d: 'M24 4L44 44L4 44z', fill: 'gold' }
        ]
      }
    })
  })

  it("turns every colour into the nearest of the emblem's cream, gold and purple", () => {
    const fills = (colours: string[]) =>
      kept(svg(colours.map((fill) => `<path d="M0 0h1v1z" fill="${fill}"/>`).join(''))).map(
        (shape) => shape.fill
      )
    expect(
      fills(['#fff', '#FFFFFF', 'white', 'rgb(250, 240, 230)', '#eee8', 'silver', '#ffffffcc'])
    ).toEqual(['cream', 'cream', 'cream', 'cream', 'cream', 'cream', 'cream'])
    expect(fills(['#f80', '#ffa500', '#ffd700', 'rgb(100% 70% 20%)', 'yellow', 'olive'])).toEqual([
      'gold',
      'gold',
      'gold',
      'gold',
      'gold',
      'gold'
    ])
    expect(fills(['#000', 'black', 'purple', 'navy', 'rgba(60, 20, 90, 0.5)'])).toEqual([
      'ink',
      'ink',
      'ink',
      'ink',
      'ink'
    ])
  })

  it('draws no part for none, a colour with no opacity, or one it cannot read, such as a gradient', () => {
    expect(
      kept(
        svg(
          [
            '<path d="M0 0h1v1z" fill="none" stroke="#fff"/>',
            '<path d="M0 0h2v2z" fill="url(#shine)" stroke="#fff"/>',
            '<path d="M0 0h3v3z" fill="#fff0" stroke="#fff"/>',
            '<path d="M0 0h4v4z" fill="rgba(255,255,255,0)" stroke="currentColor"/>',
            '<path d="M0 0h5v5z" fill="#fff" stroke="#fff" stroke-width="0"/>'
          ].join('')
        )
      )
    ).toEqual([
      { d: 'M0 0h1v1z', line: { paint: 'cream', width: 1 } },
      { d: 'M0 0h2v2z', line: { paint: 'cream', width: 1 } },
      { d: 'M0 0h3v3z', line: { paint: 'cream', width: 1 } },
      { d: 'M0 0h5v5z', fill: 'cream' }
    ])
  })

  it("fills a shape with SVG's own black, as the purple, when nothing says otherwise", () => {
    expect(kept(svg('<path d="M0 0h1v1z"/>'))).toEqual([{ d: 'M0 0h1v1z', fill: 'ink' }])
  })

  it("gives a group's paints and transforms to the shapes in it, and the drawing's own paints to all", () => {
    expect(
      kept(
        svg(
          [
            '<g fill="#f2b544" stroke="#fff" stroke-width="1.6" transform="translate(2 3)">',
            '<path d="M0 0h1v1z"/>',
            '<g fill="#fff" transform="rotate(45, 24, 24) scale(2)">',
            '<circle r="2" stroke="none"/>',
            '<rect width="4" height="4" fill="inherit" fill-rule="evenodd" transform="skewX(10)"/>',
            '</g>',
            '</g>',
            '<path d="M1 1h1v1z"/>'
          ].join(''),
          '<svg viewBox="0,0,48,48" fill="#fff">'
        )
      )
    ).toEqual([
      {
        d: 'M0 0h1v1z',
        fill: 'gold',
        line: { paint: 'cream', width: 1.6 },
        transform: 'translate(2 3)'
      },
      {
        d: 'M-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z',
        fill: 'cream',
        transform: 'translate(2 3) rotate(45 24 24) scale(2)'
      },
      {
        d: 'M0 0h4v4h-4z',
        fill: 'cream',
        line: { paint: 'cream', width: 1.6 },
        fillRule: 'evenodd',
        transform: 'translate(2 3) rotate(45 24 24) scale(2) skewX(10)'
      },
      { d: 'M1 1h1v1z', fill: 'cream' }
    ])
  })

  it('drops scripts, links, images, styles, text, filters and every other element, with what they hold', () => {
    const drawing = svg(
      [
        '<script>alert(1)</script>',
        '<script><![CDATA[ if (a < b) fetch("https://example.com") ]]></script>',
        '<style>path { fill: url(https://example.com/x.svg) }</style>',
        '<a href="https://example.com"><path d="M9 9h9v9z" fill="#fff"/></a>',
        '<image href="https://example.com/x.png" width="48" height="48"/>',
        '<use href="#shape"/>',
        '<text x="4" y="20">Hi</text>',
        '<filter id="f"><feGaussianBlur stdDeviation="2"/></filter>',
        '<defs><path id="shape" d="M8 8h8v8z" fill="#fff"/></defs>',
        '<foreignObject width="48" height="48"><div xmlns="http://www.w3.org/1999/xhtml">Hi</div></foreignObject>',
        '<svg viewBox="0 0 48 48"><path d="M7 7h7v7z" fill="#fff"/></svg>',
        '<sodipodi:namedview/>',
        '<path d="M1 1h4v4z" fill="#fff" onclick="alert(1)" style="fill: red" class="x" id="y" filter="url(#f)" href="https://example.com"/>'
      ].join('')
    )
    expect(read(drawing)).toEqual({
      ok: true,
      drawing: { viewBox: '0 0 48 48', charge: [{ d: 'M1 1h4v4z', fill: 'cream' }] }
    })
  })

  it('drops a shape it cannot draw: path data with anything but commands and numbers, or no size', () => {
    expect(
      kept(
        svg(
          [
            '<path d="javascript:alert(1)"/>',
            '<path d="M0 0h1v1z&quot;"/>',
            '<path d="M0 0 url(x)"/>',
            '<path/>',
            '<circle r="0"/>',
            '<circle r="-2"/>',
            '<ellipse rx="2"/>',
            '<rect width="10"/>',
            '<rect width="10%" height="10"/>',
            '<polygon points="1 2 3"/>',
            '<polyline points="1 2"/>',
            '<path d="M0 0h1v1z" transform="rotate(45 1)"/>',
            '<path d="M0 0h1v1z" transform="url(#x)"/>',
            '<g transform="spin(4)"><path d="M0 0h1v1z"/></g>',
            '<path d="m2 2h1v1z"/>'
          ].join('')
        )
      )
    ).toEqual([{ d: 'm2 2h1v1z', fill: 'ink' }])
  })

  it('expands no entity, so a DOCTYPE of its own reads nothing in', () => {
    const drawing = [
      '<?xml version="1.0"?>',
      '<!DOCTYPE svg [<!ENTITY secret SYSTEM "file:///etc/passwd"> <!ENTITY shape "M0 0h9v9z">]>',
      '<!-- a comment -->',
      svg('<path d="&shape;"/><path d="M0 0h1v1z" fill="#fff"/>')
    ].join('\n')
    expect(kept(drawing)).toEqual([{ d: 'M0 0h1v1z', fill: 'cream' }])
  })

  it('keeps a view box of 48 by 48 that does not start at 0', () => {
    const result = read(svg('<path d="M0 0h1v1z"/>', '<svg viewBox="-24 -24 48 48">'))
    expect(result).toMatchObject({ ok: true, drawing: { viewBox: '-24 -24 48 48' } })
  })

  it.each([
    ['no drawing', null, 'There is no game-dev.svg, so the role shows its letter.'],
    [
      'a drawing larger than 64 KB',
      svg(`<!-- ${'x'.repeat(DRAWING_MAX_BYTES)} --><path d="M0 0h1v1z"/>`),
      'game-dev.svg is larger than 64 KB, so the role shows its letter.'
    ],
    [
      'a drawing with no view box',
      svg('<path d="M0 0h1v1z"/>', '<svg width="48" height="48">'),
      'game-dev.svg is not 48 by 48, so the role shows its letter.'
    ],
    [
      'a drawing of 24 by 24',
      svg('<path d="M0 0h1v1z"/>', '<svg viewBox="0 0 24 24">'),
      'game-dev.svg is not 48 by 48, so the role shows its letter.'
    ],
    [
      'a view box that is not numbers',
      svg('<path d="M0 0h1v1z"/>', '<svg viewBox="0 0 48px 48px">'),
      'game-dev.svg is not 48 by 48, so the role shows its letter.'
    ],
    [
      'no shape the app can draw',
      svg('<script>alert(1)</script><text>G</text><circle r="0"/>'),
      'game-dev.svg has no shape the app can draw, so the role shows its letter.'
    ],
    [
      'an element that is not closed',
      '<svg viewBox="0 0 48 48"><g><path d="M0 0h1v1z"/></svg>',
      'game-dev.svg cannot be read: <g> is closed by </svg>. The role shows its letter.'
    ],
    [
      'a drawing cut off',
      '<svg viewBox="0 0 48 48"><path d="M0 0h1v1z"/>',
      'game-dev.svg cannot be read: <svg> is not closed. The role shows its letter.'
    ],
    [
      'an attribute with no quotes',
      '<svg viewBox=0><path/></svg>',
      'game-dev.svg cannot be read: <svg> has an attribute that cannot be read. The role shows its letter.'
    ],
    [
      'a comment not closed',
      '<svg viewBox="0 0 48 48"><!-- ',
      'game-dev.svg cannot be read: a comment is not closed. The role shows its letter.'
    ],
    [
      'two elements at the top',
      `${svg('<path d="M0 0h1v1z"/>')}<svg/>`,
      'game-dev.svg cannot be read: it has more than one element at the top. The role shows its letter.'
    ],
    [
      'no element',
      'just text',
      'game-dev.svg cannot be read: it has no element. The role shows its letter.'
    ],
    [
      'another kind of file',
      '<html><body>Hi</body></html>',
      'game-dev.svg cannot be read: it holds <html>, not <svg>. The role shows its letter.'
    ]
  ])('falls back on the letter for %s, and says why', (_label, text, reason) => {
    const bytes = text === null ? null : new TextEncoder().encode(text)
    expect(readDrawing(bytes, 'game-dev.svg')).toEqual({ ok: false, reason })
  })

  it('cannot read a drawing that nests elements more than 32 deep', () => {
    const deep = (depth: number) =>
      svg(`${'<g>'.repeat(depth)}<path d="M0 0h1v1z"/>${'</g>'.repeat(depth)}`)
    expect(read(deep(31))).toMatchObject({ ok: true })
    expect(read(deep(32))).toEqual({
      ok: false,
      reason:
        'game-dev.svg cannot be read: it nests elements more than 32 deep. The role shows its letter.'
    })
  })

  it('reads a drawing as large as it may be in one pass, whatever it holds', () => {
    const fill = (text: string) => text.repeat(Math.floor((DRAWING_MAX_BYTES - 200) / text.length))
    const started = performance.now()
    for (const text of [
      svg(`<path d="M0 0h1v1z" stroke-width="${fill('1')}x"/>`),
      svg(`<path d="M0 0h1v1z" transform="rotate(1)${fill(' ')}x"/>`),
      svg(`<path d="M0 0h1v1z" fill="rgb(${fill('1')}x)"/>`),
      svg(`<polygon points="${fill('1 ')}x"/>`),
      `<svg ${fill('a')}`
    ]) {
      read(text)
    }
    expect(performance.now() - started).toBeLessThan(1_000)
  })

  it('cannot read a drawing that is not UTF-8 text', () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('<svg viewBox="0 0 48 48">'), 0xff])
    expect(readDrawing(bytes, 'game-dev.svg')).toEqual({
      ok: false,
      reason: 'game-dev.svg cannot be read: it is not UTF-8 text. The role shows its letter.'
    })
  })

  it('is plain data: a copy of a drawing is the same', () => {
    const result = read(svg('<g transform="translate(1)"><circle r="3" fill="#fff"/></g>'))
    expect(structuredClone(result)).toEqual(result)
  })
})

describe('drawingFile (#534)', () => {
  it('is the role file with .svg in place of .md', () => {
    expect(drawingFile('game-dev.md')).toBe('game-dev.svg')
    expect(drawingFile('.hecaton/roles/game-dev.md')).toBe('.hecaton/roles/game-dev.svg')
  })
})

describe('readDrawingFile (#534)', () => {
  let dir: { path: string; cleanup(): void }
  beforeEach(() => {
    dir = tempFolder('hecaton-drawing-')
  })
  afterEach(() => dir.cleanup())

  it('reads a drawing whole, and gives null when there is none', async () => {
    writeFileSync(join(dir.path, 'game-dev.svg'), svg('<path d="M0 0h1v1z"/>'))
    const bytes = await readDrawingFile(join(dir.path, 'game-dev.svg'))
    expect(new TextDecoder().decode(bytes ?? new Uint8Array())).toBe(svg('<path d="M0 0h1v1z"/>'))
    expect(await readDrawingFile(join(dir.path, 'tester.svg'))).toBeNull()
  })

  it('reads one byte more than the largest drawing, and no more, so a large file is told apart', async () => {
    writeFileSync(join(dir.path, 'big.svg'), 'x'.repeat(DRAWING_MAX_BYTES * 4))
    const bytes = await readDrawingFile(join(dir.path, 'big.svg'))
    expect(bytes?.length).toBe(DRAWING_MAX_BYTES + 1)
    expect(readDrawing(bytes, 'big.svg')).toEqual({
      ok: false,
      reason: 'big.svg is larger than 64 KB, so the role shows its letter.'
    })
  })

  it('gives no bytes for what cannot be read as a file, such as a folder', async () => {
    mkdirSync(join(dir.path, 'folder.svg'))
    const bytes = await readDrawingFile(join(dir.path, 'folder.svg'))
    expect(bytes).toEqual(new Uint8Array())
    expect(readDrawing(bytes, 'folder.svg')).toMatchObject({ ok: false })
  })
})
