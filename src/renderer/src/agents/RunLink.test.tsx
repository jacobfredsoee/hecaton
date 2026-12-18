import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RunLink } from './RunLink'

describe('RunLink', () => {
  it('draws a link to the run that opens in the system browser', () => {
    const html = renderToStaticMarkup(createElement(RunLink, { link: 'https://x/runs/7' }))
    expect(html).toBe(
      ' <a href="https://x/runs/7" target="_blank" rel="noreferrer">Open the run</a>'
    )
  })

  it('draws nothing without a link', () => {
    expect(renderToStaticMarkup(createElement(RunLink, {}))).toBe('')
    expect(renderToStaticMarkup(createElement(RunLink, { link: null }))).toBe('')
    expect(renderToStaticMarkup(createElement(RunLink, { link: '' }))).toBe('')
  })
})
