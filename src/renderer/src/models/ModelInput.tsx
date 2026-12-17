import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent
} from 'react'
import { MODEL_NAME } from '../../../shared/models'
import { FieldArrow } from './FieldArrow'
import {
  CLOSED,
  DEFAULT_VALUE,
  isCurrent,
  listAfter,
  listEntries,
  listPlace,
  listView,
  type ListEvent,
  type ListState
} from './modelList'

interface ModelInputProps {
  id: string
  value: string
  /**
   * Shown when empty: what empty means here, such as Default or the role
   * file's model. Also the text of the list's first entry, the default (#169).
   */
  placeholder: string
  onChange(value: string): void
  /**
   * For a field with no visible label, such as in the agent bar (#165): its
   * accessible name, and its tooltip while the model is not wrong.
   */
  label?: string
  /**
   * Its tooltip while the model is not wrong, when it says more than `label`,
   * such as what empty means under a role in the agent bar (#201).
   */
  tooltip?: string
  disabled?: boolean
}

/**
 * Why a value is not a model, or null when it is one (#39): empty is the
 * default, and any alias or full model name that matches MODEL_NAME is
 * accepted, so no list of model names can go stale.
 */
export function modelProblem(value: string): string | null {
  const model = value.trim()
  return model === '' || MODEL_NAME.test(model)
    ? null
    : `"${model}" is not a model. Use an alias such as opus, or a full model name such as claude-opus-5-5.`
}

/**
 * The Model field (#164): a text field and a list of the default (#169) and
 * Claude Code's aliases, in the ARIA combobox pattern. Opening the list, by
 * its arrow, Alt+Down or Down, offers every entry whatever the field holds;
 * typing offers the ones that contain what was typed. A browser's datalist did
 * the latter only, so a field holding `opus` offered nothing else. Picking the
 * default empties the field, which then shows its placeholder. `modelList.ts`
 * decides what the list offers and which entry is highlighted.
 *
 * The list is a popover in the top layer, placed under the field, so no bar,
 * dialog or pane edge cuts it off.
 */
export function ModelInput({
  id,
  value,
  placeholder,
  onChange,
  label,
  tooltip,
  disabled
}: ModelInputProps): JSX.Element {
  const problem = modelProblem(value)
  const [list, setList] = useState<ListState>(CLOSED)
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const entries = useMemo(() => listEntries(placeholder), [placeholder])
  const { shown, active } = listView(list, value, entries)
  const expanded = !disabled && shown.length > 0
  const count = shown.length
  const listId = `${id}-aliases`
  const optionId = (entry: string): string =>
    entry === DEFAULT_VALUE ? `${id}-default` : `${id}-alias-${entry}`

  const send = (event: ListEvent): void =>
    setList((state) => listAfter(state, event, value, entries))
  const pick = (entry: string): void => {
    setList(CLOSED)
    if (entry !== value) onChange(entry)
  }

  // Shown in the top layer while it offers something, and kept under the field.
  useLayoutEffect(() => {
    const box = boxRef.current
    const popup = listRef.current
    if (!box || !popup) return
    if (!expanded) {
      if (popup.matches(':popover-open')) popup.hidePopover()
      return
    }
    if (!popup.matches(':popover-open')) popup.showPopover()
    const place = (): void => {
      const field = box.getBoundingClientRect()
      popup.style.minWidth = `${field.width}px`
      const { top, left } = listPlace(
        field,
        { width: popup.offsetWidth, height: popup.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight }
      )
      popup.style.top = `${top}px`
      popup.style.left = `${left}px`
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [expanded, count])

  // A click outside the field and its list closes the list.
  useEffect(() => {
    if (!expanded) return
    const away = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !boxRef.current?.contains(event.target)) {
        setList(CLOSED)
      }
    }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [expanded])

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!expanded) send({ kind: 'open', highlight: event.altKey ? 'current' : 'first' })
        else if (!event.altKey) send({ kind: 'move', by: 1 })
        return
      case 'ArrowUp':
        if (!expanded) return
        event.preventDefault()
        send(event.altKey ? { kind: 'close' } : { kind: 'move', by: -1 })
        return
      case 'Enter':
        if (!expanded) return
        if (active === null) {
          send({ kind: 'close' })
          return
        }
        event.preventDefault()
        pick(active)
        return
      case 'Escape':
        if (!expanded) return
        // Closes the list only, not a dialog the field is in.
        event.preventDefault()
        event.stopPropagation()
        send({ kind: 'close' })
        return
    }
  }

  return (
    <div className="model-input" ref={boxRef}>
      <input
        ref={inputRef}
        id={id}
        className="model-input-field"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active !== null ? optionId(active) : undefined}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        title={problem ?? tooltip ?? label}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          onChange(event.target.value)
          send({ kind: 'type' })
        }}
        onKeyDown={onKeyDown}
        onBlur={() => send({ kind: 'close' })}
      />
      <button
        type="button"
        className="model-input-arrow"
        // Reached by Alt+Down from the field, as in the combobox pattern.
        tabIndex={-1}
        aria-label="Show all aliases"
        title="Show all aliases"
        aria-controls={listId}
        aria-expanded={expanded}
        disabled={disabled}
        // Keeps the focus in the field.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          inputRef.current?.focus()
          send(expanded ? { kind: 'close' } : { kind: 'open', highlight: 'current' })
        }}
      >
        <FieldArrow />
      </button>
      <ul
        id={listId}
        ref={listRef}
        className="model-list"
        role="listbox"
        aria-label="Aliases"
        popover="manual"
      >
        {shown.map((entry) => {
          const current = isCurrent(entry, value)
          return (
            <li
              key={optionId(entry.value)}
              id={optionId(entry.value)}
              className="model-list-option"
              role="option"
              aria-selected={current}
              data-active={entry.value === active ? 'true' : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => {
                if (entry.value !== active) send({ kind: 'hover', value: entry.value })
              }}
              onClick={() => pick(entry.value)}
            >
              {/* The current value's check mark: a shape, so its text is the entry's alone. */}
              <span className="model-list-check" aria-hidden="true">
                {current ? (
                  <svg viewBox="0 0 10 8" width="10" height="8">
                    <path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                ) : null}
              </span>
              {entry.text}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
