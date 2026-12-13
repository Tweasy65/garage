import { useNavigate } from '@tanstack/react-router'
import { CarFront, ClipboardList, Plus, Search, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Command = {
  id: string
  label: string
  hint: string
  icon: LucideIcon
  run: () => void
}

/**
 * The header's ⌘K bar: jump to a page, start a common task, or search the collection.
 */
export default function CommandBar() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [mounted, setMounted] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [open])

  const commands = useMemo<Command[]>(() => {
    const close = (fn: () => void) => () => {
      setOpen(false)
      fn()
    }
    const all: Command[] = [
      { id: 'collection', label: 'Collection', hint: 'Go to', icon: CarFront, run: close(() => void navigate({ to: '/' })) },
      { id: 'projects', label: 'Projects', hint: 'Go to', icon: ClipboardList, run: close(() => void navigate({ to: '/projects' })) },
      { id: 'service', label: 'Service', hint: 'Go to', icon: Wrench, run: close(() => void navigate({ to: '/service' })) },
      { id: 'add', label: 'Add vehicle', hint: 'Action', icon: Plus, run: close(() => void navigate({ to: '/', search: { add: true } })) },
      { id: 'log', label: 'Log service', hint: 'Action', icon: Wrench, run: close(() => void navigate({ to: '/service', search: { log: true } })) },
    ]
    const q = query.trim().toLowerCase()
    const matches = q ? all.filter((command) => command.label.toLowerCase().includes(q)) : all
    if (q) {
      matches.push({
        id: 'search',
        label: `Search collection for “${query.trim()}”`,
        hint: 'Search',
        icon: Search,
        run: close(() => void navigate({ to: '/', search: { q: query.trim() } })),
      })
    }
    return matches
  }, [navigate, query])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') setOpen(false)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, commands.length - 1))
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      commands[active]?.run()
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search and commands"
        className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-md border border-line bg-surface text-fg-3 transition hover:border-line-strong hover:text-fg-2 sm:h-9 md:ml-auto md:w-full md:max-w-sm md:justify-start md:px-3"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden flex-1 truncate text-left md:block">Search cars, services, parts…</span>
        <span className="kbd hidden md:inline-flex">⌘K</span>
      </button>

      {open && mounted
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
              <button
                type="button"
                className="fixed inset-0 bg-[rgb(5_6_8/0.72)]"
                aria-label="Close search"
                onClick={() => setOpen(false)}
              />
              <div role="dialog" aria-modal="true" aria-label="Search and commands" className="card-overlay relative w-full max-w-lg overflow-hidden">
                <label className="flex items-center gap-3 border-b border-line px-4">
                  <Search className="size-4 shrink-0 text-fg-3" />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value)
                      setActive(0)
                    }}
                    onKeyDown={onKeyDown}
                    placeholder="Type a page, an action, or a car…"
                    className="h-13 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-3"
                    aria-label="Search"
                  />
                  <span className="kbd">Esc</span>
                </label>
                <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
                  {commands.map((command, index) => {
                    const Icon = command.icon
                    return (
                      <li key={command.id} role="option" aria-selected={index === active}>
                        <button
                          type="button"
                          onMouseEnter={() => setActive(index)}
                          onClick={command.run}
                          className={`flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm ${
                            index === active ? 'bg-accent-soft text-accent-fg' : 'text-fg-2'
                          }`}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="flex-1 truncate font-medium">{command.label}</span>
                          <span className="text-xs text-fg-3">{command.hint}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
