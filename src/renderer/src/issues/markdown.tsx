// An issue's description as GitHub-flavoured Markdown (#85, docs/wiki/security.md).
// The text comes from GitHub and is not trusted. It is parsed into a syntax
// tree and drawn as React elements, never put into the page as an HTML string:
// - raw HTML in it is shown as text;
// - images are not loaded: each is a link with its alt text;
// - only http and https links are links, and they open in the system browser.

import type { Definition, List, ListItem, Nodes, Root, TableRow } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { gfm } from 'micromark-extension-gfm'
import { useMemo, type JSX, type ReactNode } from 'react'

/** Parses GitHub-flavoured Markdown: tables, task lists, strikethrough, autolinks, footnotes. */
export function parseMarkdown(text: string): Root {
  return fromMarkdown(text, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] })
}

/** Whether a link may be a link: only http and https, as for every link in the app. */
export function isWebLink(url: string): boolean {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/** Draws Markdown text from GitHub as elements. Parsed again only when the text changes. */
export function Markdown({ text }: { text: string }): JSX.Element {
  const content = useMemo(() => {
    const root = parseMarkdown(text)
    const definitions = new Map<string, Definition>()
    collectDefinitions(root, definitions)
    return renderChildren(root.children, { definitions, tight: false, inline: false })
  }, [text])
  return <div className="markdown">{content}</div>
}

interface Context {
  definitions: ReadonlyMap<string, Definition>
  /** Inside a tight list, whose items' paragraphs are drawn without a paragraph of their own. */
  tight: boolean
  /** Inside a paragraph or another run of text. */
  inline: boolean
}

function collectDefinitions(node: Nodes, into: Map<string, Definition>): void {
  if (node.type === 'definition' && !into.has(node.identifier)) into.set(node.identifier, node)
  if ('children' in node) for (const child of node.children) collectDefinitions(child, into)
}

function renderChildren(nodes: readonly Nodes[], context: Context): ReactNode[] {
  return nodes.map((node, index) => render(node, index, context))
}

function render(node: Nodes, key: number, context: Context): ReactNode {
  const children = (nodes: readonly Nodes[]): ReactNode[] =>
    renderChildren(nodes, { ...context, inline: true })
  switch (node.type) {
    case 'paragraph':
      return context.tight ? (
        <span key={key} className="md-tight">
          {children(node.children)}
        </span>
      ) : (
        <p key={key}>{children(node.children)}</p>
      )
    case 'heading':
      return heading(node.depth, key, children(node.children))
    case 'thematicBreak':
      return <hr key={key} />
    case 'blockquote':
      return (
        <blockquote key={key}>
          {renderChildren(node.children, { ...context, tight: false })}
        </blockquote>
      )
    case 'list':
      return list(node, key, context)
    case 'listItem':
      return listItem(node, key, context, false)
    case 'code':
      return (
        <pre key={key}>
          <code>{node.value}</code>
        </pre>
      )
    case 'html':
      // Raw HTML is shown as the text it is.
      return context.inline ? (
        node.value
      ) : (
        <p key={key} className="md-html">
          {node.value}
        </p>
      )
    case 'table':
      return table(node.children, node.align ?? [], key, context)
    case 'tableRow':
    case 'tableCell':
      // Drawn by their table.
      return null
    case 'text':
      return node.value
    case 'emphasis':
      return <em key={key}>{children(node.children)}</em>
    case 'strong':
      return <strong key={key}>{children(node.children)}</strong>
    case 'delete':
      return <del key={key}>{children(node.children)}</del>
    case 'inlineCode':
      return <code key={key}>{node.value}</code>
    case 'break':
      return <br key={key} />
    case 'link':
      return link(node.url, node.title, key, children(node.children))
    case 'linkReference': {
      const definition = context.definitions.get(node.identifier)
      return definition ? (
        link(definition.url, definition.title, key, children(node.children))
      ) : (
        <span key={key}>{children(node.children)}</span>
      )
    }
    case 'image':
      return image(node.url, node.alt, key)
    case 'imageReference': {
      const definition = context.definitions.get(node.identifier)
      return definition ? image(definition.url, node.alt, key) : (node.alt ?? '')
    }
    case 'definition':
      return null
    case 'footnoteReference':
      return <sup key={key}>[{node.label ?? node.identifier}]</sup>
    case 'footnoteDefinition':
      return (
        <div key={key} className="md-footnote">
          <sup>[{node.label ?? node.identifier}]</sup> {renderChildren(node.children, context)}
        </div>
      )
    default:
      // Anything else the parser may give is drawn as its text, never as markup.
      return 'value' in node && typeof node.value === 'string' ? node.value : null
  }
}

/**
 * Headings sit under the view's own title, so a `#` is drawn one level below
 * it. The class keeps the size the Markdown asked for.
 */
function heading(depth: number, key: number, content: ReactNode[]): ReactNode {
  const Level = `h${Math.min(depth + 3, 6)}` as 'h4' | 'h5' | 'h6'
  return (
    <Level key={key} className={`md-h${depth}`}>
      {content}
    </Level>
  )
}

function list(node: List, key: number, context: Context): ReactNode {
  const inner: Context = { ...context, tight: node.spread !== true }
  const items = node.children.map((item, index) => listItem(item, index, inner, true))
  const tasks = node.children.some((item) => typeof item.checked === 'boolean')
  const className = tasks ? 'md-task-list' : undefined
  return node.ordered ? (
    <ol
      key={key}
      start={node.start === 1 ? undefined : (node.start ?? undefined)}
      className={className}
    >
      {items}
    </ol>
  ) : (
    <ul key={key} className={className}>
      {items}
    </ul>
  )
}

function listItem(node: ListItem, key: number, context: Context, inList: boolean): ReactNode {
  const inner: Context = { ...context, tight: inList && context.tight && node.spread !== true }
  const content = renderChildren(node.children, inner)
  if (typeof node.checked !== 'boolean') return <li key={key}>{content}</li>
  // A task is shown, not clickable: nothing here can change the issue.
  return (
    <li key={key} className="md-task">
      <input type="checkbox" checked={node.checked} disabled readOnly />
      {content}
    </li>
  )
}

function table(
  rows: readonly TableRow[],
  align: readonly ('left' | 'right' | 'center' | null)[],
  key: number,
  context: Context
): ReactNode {
  const cells = (row: TableRow, Cell: 'th' | 'td'): ReactNode =>
    row.children.map((cell, index) => (
      <Cell key={index} style={{ textAlign: align[index] ?? undefined }}>
        {renderChildren(cell.children, { ...context, inline: true })}
      </Cell>
    ))
  const [head, ...body] = rows
  return (
    <div key={key} className="md-table">
      <table>
        {head ? (
          <thead>
            <tr>{cells(head, 'th')}</tr>
          </thead>
        ) : null}
        <tbody>
          {body.map((row, index) => (
            <tr key={index}>{cells(row, 'td')}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function link(
  url: string,
  title: string | null | undefined,
  key: number,
  content: ReactNode[]
): ReactNode {
  if (!isWebLink(url)) return <span key={key}>{content}</span>
  // Opened in the system browser by the main process (docs/wiki/security.md).
  return (
    <a key={key} href={url} title={title ?? undefined} target="_blank" rel="noreferrer">
      {content}
    </a>
  )
}

/** An image is never loaded: it is a link to it, named by its alt text. */
function image(url: string, alt: string | null | undefined, key: number): ReactNode {
  const name = alt?.trim() ? alt : 'Image'
  if (!isWebLink(url)) return <span key={key}>{name}</span>
  return (
    <a key={key} className="md-image" href={url} target="_blank" rel="noreferrer">
      {name}
    </a>
  )
}
