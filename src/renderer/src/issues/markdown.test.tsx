import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { isWebLink, Markdown } from './markdown'

function html(text: string): string {
  return renderToStaticMarkup(createElement(Markdown, { text }))
}

describe('Markdown from GitHub (#85)', () => {
  it('shows raw HTML as text, inline and as a block', () => {
    const inline = html('Some <b>bold</b> and <script>alert(1)</script> here')
    expect(inline).toContain('&lt;b&gt;bold&lt;/b&gt;')
    expect(inline).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(inline).not.toMatch(/<b>|<script/)

    const block = html(
      '<details>\n<summary>More</summary>\n\nHidden\n</details>\n\n<!-- hecaton -->'
    )
    expect(block).toContain('&lt;details&gt;')
    expect(block).toContain('&lt;!-- hecaton --&gt;')
    expect(block).not.toMatch(/<details|<summary/)

    const image = html('<img src="https://example.com/x.png" onerror="alert(1)">')
    expect(image).not.toContain('<img')
    expect(image).toContain('&lt;img src=')
  })

  it('shows an image as a link with its alt text, and never loads it', () => {
    const out = html('Look: ![A cat](https://example.com/cat.png "Cat")')
    expect(out).toContain(
      '<a class="md-image" href="https://example.com/cat.png" target="_blank" rel="noreferrer">A cat</a>'
    )
    expect(out).not.toContain('<img')
    expect(html('![](https://example.com/x.png)')).toContain('>Image</a>')
    // A reference image too.
    const reference = html('![Diagram][d]\n\n[d]: https://example.com/d.png')
    expect(reference).toContain('href="https://example.com/d.png"')
    expect(reference).not.toContain('<img')
  })

  it('makes only http and https links into links', () => {
    const scripted = html('[click me](javascript:alert(1))')
    expect(scripted).not.toContain('<a')
    expect(scripted).not.toContain('javascript')
    expect(scripted).toContain('click me')

    for (const url of ['JaVaScRiPt:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', '/a']) {
      expect(html(`[x](${url})`)).not.toContain('<a')
    }
    expect(html('![x](javascript:alert(1))')).not.toContain('<a')

    expect(html('[docs](https://example.com/docs)')).toContain(
      '<a href="https://example.com/docs" target="_blank" rel="noreferrer">docs</a>'
    )
    expect(html('See https://example.com and www.example.org')).toContain(
      'href="https://example.com"'
    )
    expect(html('[ref]\n\n[ref]: http://example.com/r')).toContain('href="http://example.com/r"')
  })

  it('shows a task list with boxes that cannot be clicked', () => {
    const out = html('- [x] Done\n- [ ] To do\n- Plain')
    expect(out).toContain('<ul class="md-task-list">')
    expect(out).toContain('<input type="checkbox" disabled="" readOnly="" checked=""/>')
    expect(out).toContain(
      '<input type="checkbox" disabled="" readOnly=""/><span class="md-tight">To do</span>'
    )
    expect(out.match(/<input/g)).toHaveLength(2)
    expect(out).toContain('Done')
    expect(out).toContain('To do')
  })

  it('draws a table with its alignment', () => {
    const out = html('| Name | Count |\n| --- | :-: |\n| apples | **3** |')
    expect(out).toContain('<table>')
    expect(out).toContain('<thead><tr><th>Name</th><th style="text-align:center">Count</th></tr>')
    expect(out).toContain(
      '<tbody><tr><td>apples</td><td style="text-align:center"><strong>3</strong></td></tr></tbody>'
    )
  })

  it('draws headings, lists, code blocks, quotes and inline marks', () => {
    const out = html(
      [
        '# Goal',
        '',
        '## Scope',
        '',
        '1. one',
        '2. two',
        '',
        '```ts',
        'const a = "<b>"',
        '```',
        '',
        '> quoted `code` ~~old~~ *em*'
      ].join('\n')
    )
    expect(out).toContain('<h4 class="md-h1">Goal</h4>')
    expect(out).toContain('<h5 class="md-h2">Scope</h5>')
    expect(out).toContain('<ol><li><span class="md-tight">one</span></li>')
    expect(out).toContain('<pre><code>const a = &quot;&lt;b&gt;&quot;</code></pre>')
    expect(out).toContain(
      '<blockquote><p>quoted <code>code</code> <del>old</del> <em>em</em></p></blockquote>'
    )
  })
})

describe('isWebLink', () => {
  it('allows only http and https', () => {
    expect(isWebLink('https://github.com/o/r')).toBe(true)
    expect(isWebLink('http://example.com')).toBe(true)
    expect(isWebLink('javascript:alert(1)')).toBe(false)
    expect(isWebLink('mailto:a@b.c')).toBe(false)
    expect(isWebLink('relative/path')).toBe(false)
  })
})
