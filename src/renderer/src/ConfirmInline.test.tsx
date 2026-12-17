import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConfirmInline } from './ConfirmInline'

function render(className?: 'confirm'): string {
  return renderToStaticMarkup(
    <ConfirmInline
      label="Stop #3"
      action="Stop"
      onConfirm={() => {}}
      onCancel={() => {}}
      className={className}
    >
      Stop the team?
    </ConfirmInline>
  )
}

describe('ConfirmInline', () => {
  it('is a dialog named by its label, with the question, the action and Cancel', () => {
    const html = render()
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-label="Stop #3"')
    expect(html).toContain('<p>Stop the team?</p>')
    expect(html).toMatch(
      /<button type="button">Stop<\/button><button type="button">Cancel<\/button>/
    )
  })

  it('is a confirm-inline unless it is given the class confirm', () => {
    expect(render()).toContain('class="confirm-inline"')
    expect(render('confirm')).toContain('class="confirm"')
  })
})
