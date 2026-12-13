import { Link, useRouter } from '@tanstack/react-router'
import { ChevronRight, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'

import ProjectItemDetailDrawer from '@/components/garage/ProjectItemDetailDrawer'
import {
  PROJECT_AREA_LABELS,
  PROJECT_AREAS,
  sortProjectItems,
  type ProjectArea,
} from '@/lib/projectItems'
import type { ProjectItem, VehicleDetail } from '@/lib/vehicleTypes'
import {
  addProjectItem,
  updateProjectItem,
} from '@/server/projectItems'

export default function CardboardPage({ vehicle }: { vehicle: VehicleDetail }) {
  const router = useRouter()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const items = useMemo(
    () => sortProjectItems(vehicle.projectItems),
    [vehicle.projectItems],
  )
  const selected = items.find((item) => item.id === selectedId) ?? null
  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`
  const done = items.filter((item) => item.done).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0

  async function refresh() {
    await router.invalidate()
  }

  async function handleToggle(id: string, done: boolean) {
    await updateProjectItem({ data: { id, done } })
    await refresh()
  }

  async function handleAdd(input: {
    title: string
    notes?: string | null
    area: ProjectArea
  }) {
    await addProjectItem({
      data: { ...input, vehicleId: vehicle.id },
    })
    await refresh()
  }

  async function handleSaveDetails(
    id: string,
    values: {
      title: string
      notes: string | null
      instructionsMd: string | null
      area: ProjectArea
    },
  ) {
    await updateProjectItem({ data: { id, ...values } })
    await refresh()
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-8 md:py-8 md:pb-16 print:p-0">
      <div className="frame-toolbar print:hidden">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-fg-3">
          <Link to="/projects" className="hover:text-fg">
            Projects
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <Link
            to="/vehicles/$vehicleId"
            params={{ vehicleId: vehicle.id }}
            search={{ tab: 'project' }}
            className="truncate font-medium text-fg hover:text-accent-fg"
          >
            {vehicle.make} {vehicle.model}
          </Link>
        </nav>
        <div className="order-last flex w-full min-w-0 items-center gap-3 md:order-none md:ml-auto md:w-56">
          <div className="progress flex-1">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-[13px] tabular-nums text-fg-2">
            {done}/{items.length}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <div className="segmented" role="group" aria-label="View">
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: vehicle.id }}
              search={{ tab: 'project' }}
            >
              Board
            </Link>
            <button type="button" aria-pressed="true">
              Cardboard
            </button>
          </div>
          <button type="button" className="btn btn-sm btn-icon hidden sm:inline-flex" onClick={() => window.print()} aria-label="Print">
            <Printer />
          </button>
        </div>
      </div>

      <div className="cardboard-stage px-3 py-8 md:px-6 md:py-12 print:border-0 print:bg-none">
      <article className="cardboard-sheet mx-auto max-w-xl rotate-[-1.1deg] py-9 pr-6 pl-8 md:py-12 md:pr-13 md:pl-15">
        <span
          className="cardboard-tape -rotate-12"
          style={{ top: 18, left: -18 }}
          aria-hidden
        />
        <span
          className="cardboard-tape rotate-[18deg]"
          style={{ top: 22, right: -16 }}
          aria-hidden
        />
        {items.length > 0 ? (
          <span className="cardboard-tally" aria-label={`${done} of ${items.length} done`}>
            <b>
              {done}/{items.length}
            </b>
            done
          </span>
        ) : null}

        <p className="cardboard-stamp text-xs">Project list</p>
        <h1 className="cardboard-title mt-3 pr-20 text-5xl md:pr-28 md:text-6xl">
          {label}
        </h1>
        {vehicle.trim ? (
          <p className="cardboard-stamp mt-2 text-xs opacity-70">{vehicle.trim}</p>
        ) : null}
        <p className="cardboard-stamp mt-4 text-xs opacity-60 print:hidden">
          Tap a line for details · box to cross off
        </p>

        {items.length === 0 ? (
          <p className="cardboard-marker mt-10 text-2xl leading-relaxed opacity-50">
            Nothing written down yet.
          </p>
        ) : (
          <ul className="mt-8 space-y-1">
            {items.map((item) => (
              <CardboardLine
                key={item.id}
                item={item}
                onToggle={handleToggle}
                onOpen={() => setSelectedId(item.id)}
              />
            ))}
          </ul>
        )}

        <AddCardboardLine onAdd={handleAdd} />
      </article>
      </div>

      <ProjectItemDetailDrawer
        item={selected}
        open={selected != null}
        onClose={() => setSelectedId(null)}
        onSave={handleSaveDetails}
      />
    </div>
  )
}

function wobble(id: string) {
  let n = 0
  for (const char of id) n = (n + char.charCodeAt(0)) % 13
  return (n - 6) * 0.28
}

function CardboardLine({
  item,
  onToggle,
  onOpen,
}: {
  item: ProjectItem
  onToggle: (id: string, done: boolean) => Promise<void>
  onOpen: () => void
}) {
  const [pending, setPending] = useState(false)

  async function toggle() {
    if (pending) return
    setPending(true)
    try {
      await onToggle(item.id, !item.done)
    } finally {
      setPending(false)
    }
  }

  return (
    <li
      className="flex items-start gap-3"
      style={{ transform: `rotate(${wobble(item.id)}deg)` }}
    >
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={pending}
        className="cardboard-marker mt-2 flex size-[26px] shrink-0 items-center justify-center rounded-[3px_5px_2px_4px] border-[2.5px] border-kraft-ink text-lg leading-none"
        aria-pressed={item.done}
        aria-label={item.done ? `Mark ${item.title} as not done` : `Cross off ${item.title}`}
      >
        {item.done ? '✕' : ''}
      </button>
      <button
        type="button"
        onClick={onOpen}
        className={`cardboard-marker min-w-0 flex-1 py-1 text-left text-[1.35rem] leading-snug md:text-[1.8rem] ${
          item.done ? 'cardboard-line-done' : ''
        }`}
      >
        <span className="cardboard-label">{item.title}</span>
        {item.notes ? (
          <span className="mt-0.5 block font-stamp text-xs tracking-wide opacity-75">
            {PROJECT_AREA_LABELS[item.area]} · {item.notes}
          </span>
        ) : (
          <span className="mt-0.5 block font-stamp text-xs tracking-wide opacity-75">
            {PROJECT_AREA_LABELS[item.area]}
          </span>
        )}
      </button>
    </li>
  )
}

function AddCardboardLine({
  onAdd,
}: {
  onAdd: (input: {
    title: string
    notes?: string | null
    area: ProjectArea
  }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [area, setArea] = useState<ProjectArea>('misc')
  const [pending, setPending] = useState(false)

  async function submit() {
    const next = title.trim()
    if (!next || pending) return
    setPending(true)
    try {
      await onAdd({ title: next, area })
      setTitle('')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className="mt-8"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <select
          className="cardboard-select text-[13px] uppercase tracking-widest"
          value={area}
          onChange={(event) => setArea(event.target.value as ProjectArea)}
          disabled={pending}
          aria-label="Category"
        >
          {PROJECT_AREAS.map((value) => (
            <option key={value} value={value}>
              {PROJECT_AREA_LABELS[value]}
            </option>
          ))}
        </select>
        <input
          className="cardboard-input min-w-0 flex-1 text-xl md:text-2xl"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="write the next thing…"
          disabled={pending}
          aria-label="Add to cardboard list"
        />
      </div>
    </form>
  )
}
