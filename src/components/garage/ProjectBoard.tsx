import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import ProjectItemDetailDrawer from '@/components/garage/ProjectItemDetailDrawer'
import type { ProjectListLayout } from '@/components/garage/ProjectListLayoutToggle'
import {
  itemsForArea,
  PROJECT_AREA_LABELS,
  PROJECT_AREAS,
  sortProjectItems,
  type ProjectArea,
} from '@/lib/projectItems'
import type { ProjectItem } from '@/lib/vehicleTypes'

type ProjectBoardProps = {
  items: ProjectItem[]
  layout?: ProjectListLayout
  onAdd: (input: {
    title: string
    notes?: string | null
    area: ProjectArea
  }) => Promise<void>
  onToggle: (id: string, done: boolean) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onSaveDetails: (
    id: string,
    values: {
      title: string
      notes: string | null
      instructionsMd: string | null
      area: ProjectArea
    },
  ) => Promise<void>
  onReorder: (orderedIds: string[]) => Promise<void>
}

export default function ProjectBoard({
  items,
  layout = 'category',
  onAdd,
  onToggle,
  onDelete,
  onSaveDetails,
  onReorder,
}: ProjectBoardProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = items.find((item) => item.id === selectedId) ?? null

  const list =
    layout === 'list' ? (
      <section className="p-4 md:p-5">
        {items.length === 0 ? (
          <p className="mb-3 text-sm text-fg-3">Nothing on the list yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {sortProjectItems(items).map((item, index, list) => (
              <ProjectItemRow
                key={item.id}
                item={item}
                showArea
                onToggle={onToggle}
                onDelete={onDelete}
                onOpen={() => setSelectedId(item.id)}
                canMoveUp={index > 0}
                canMoveDown={index < list.length - 1}
                onMove={(direction) =>
                  void moveItem(list, index, direction, onReorder)
                }
              />
            ))}
          </ul>
        )}
        <AddItemRow allowAreaSelect onAdd={onAdd} />
      </section>
    ) : (
      <div className="grid gap-3 p-3 sm:grid-cols-2 md:p-4 xl:grid-cols-3">
        {PROJECT_AREAS.map((area) => (
          <ProjectAreaSection
            key={area}
            area={area}
            items={itemsForArea(items, area)}
            onAdd={onAdd}
            onToggle={onToggle}
            onDelete={onDelete}
            onReorder={onReorder}
            onOpen={(id) => setSelectedId(id)}
          />
        ))}
      </div>
    )

  return (
    <>
      {list}
      <ProjectItemDetailDrawer
        item={selected}
        open={selected != null}
        onClose={() => setSelectedId(null)}
        onSave={onSaveDetails}
      />
    </>
  )
}

function ProjectAreaSection({
  area,
  items,
  onAdd,
  onToggle,
  onDelete,
  onReorder,
  onOpen,
}: {
  area: ProjectArea
  items: ProjectItem[]
  onAdd: ProjectBoardProps['onAdd']
  onToggle: ProjectBoardProps['onToggle']
  onDelete: ProjectBoardProps['onDelete']
  onReorder: ProjectBoardProps['onReorder']
  onOpen: (id: string) => void
}) {
  const openCount = items.filter((item) => !item.done).length

  return (
    <section className="flex min-w-0 flex-col rounded-md border border-line-subtle bg-raised/50 p-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="eyebrow">{PROJECT_AREA_LABELS[area]}</h3>
        <span className="text-xs tabular-nums text-fg-3">
          {items.length ? `${items.length - openCount}/${items.length}` : 'Empty'}
        </span>
      </div>
      <ul className="mt-2 space-y-0.5">
        {items.map((item, index, list) => (
          <ProjectItemRow
            key={item.id}
            item={item}
            onToggle={onToggle}
            onDelete={onDelete}
            onOpen={() => onOpen(item.id)}
            canMoveUp={index > 0}
            canMoveDown={index < list.length - 1}
            onMove={(direction) =>
              void moveItem(list, index, direction, onReorder)
            }
          />
        ))}
      </ul>
      <AddItemRow area={area} onAdd={onAdd} />
    </section>
  )
}

function moveItem(
  items: ProjectItem[],
  index: number,
  direction: -1 | 1,
  onReorder: ProjectBoardProps['onReorder'],
) {
  const next = index + direction
  if (next < 0 || next >= items.length) return
  const ordered = items.map((item) => item.id)
  const [moved] = ordered.splice(index, 1)
  if (!moved) return
  ordered.splice(next, 0, moved)
  return onReorder(ordered)
}

function ProjectItemRow({
  item,
  showArea,
  onToggle,
  onDelete,
  onOpen,
  canMoveUp,
  canMoveDown,
  onMove,
}: {
  item: ProjectItem
  showArea?: boolean
  onToggle: ProjectBoardProps['onToggle']
  onDelete: ProjectBoardProps['onDelete']
  onOpen: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (direction: -1 | 1) => void
}) {
  const [pending, setPending] = useState(false)

  async function toggle() {
    setPending(true)
    try {
      await onToggle(item.id, !item.done)
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!window.confirm('Remove this from the list?')) return
    setPending(true)
    try {
      await onDelete(item.id)
    } finally {
      setPending(false)
    }
  }

  return (
    <li className="group flex items-start gap-1 rounded-md pr-1 transition hover:bg-white/[0.03]">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        disabled={pending}
        onClick={() => void toggle()}
        className="check"
        aria-label={item.done ? `Mark ${item.title} as not done` : `Mark ${item.title} done`}
      />
      <div className="min-w-0 flex-1 py-1.5">
        <button
          type="button"
          className={`block w-full text-left ${item.done ? 'project-item-done text-sm' : 'text-sm hover:text-accent-fg'}`}
          onClick={onOpen}
        >
          {item.title}
        </button>
        {showArea || item.notes ? (
          <button
            type="button"
            className="block w-full text-left text-xs text-fg-3 hover:text-fg-2"
            onClick={onOpen}
          >
            {showArea ? (
              <span className={item.done ? 'line-through' : undefined}>
                {PROJECT_AREA_LABELS[item.area]}
              </span>
            ) : null}
            {showArea && item.notes ? ' · ' : null}
            {item.notes ? (
              <span className={item.done ? 'line-through' : undefined}>
                {item.notes}
              </span>
            ) : null}
          </button>
        ) : null}
      </div>
      <div className="mt-1 flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button
          type="button"
          className="grid size-7 place-items-center rounded-sm text-fg-3 hover:bg-raised hover:text-fg disabled:opacity-30"
          onClick={() => onMove(-1)}
          disabled={pending || !canMoveUp}
          aria-label={`Move ${item.title} up`}
        >
          <ChevronUp className="size-3.5" />
        </button>
        <button
          type="button"
          className="grid size-7 place-items-center rounded-sm text-fg-3 hover:bg-raised hover:text-fg disabled:opacity-30"
          onClick={() => onMove(1)}
          disabled={pending || !canMoveDown}
          aria-label={`Move ${item.title} down`}
        >
          <ChevronDown className="size-3.5" />
        </button>
        <button
          type="button"
          className="grid size-7 place-items-center rounded-sm text-fg-3 hover:bg-raised hover:text-danger-fg"
          onClick={() => void remove()}
          disabled={pending}
          aria-label={`Remove ${item.title}`}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  )
}

function AddItemRow({
  area = 'misc',
  allowAreaSelect,
  onAdd,
}: {
  area?: ProjectArea
  allowAreaSelect?: boolean
  onAdd: ProjectBoardProps['onAdd']
}) {
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [selectedArea, setSelectedArea] = useState<ProjectArea>(area)
  const [showNotes, setShowNotes] = useState(false)
  const [editing, setEditing] = useState(Boolean(allowAreaSelect))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    const nextTitle = title.trim()
    if (!nextTitle || pending) return
    setPending(true)
    setError(null)
    try {
      await onAdd({
        title: nextTitle,
        notes: notes.trim() || null,
        area: allowAreaSelect ? selectedArea : area,
      })
      setTitle('')
      setNotes('')
      setShowNotes(false)
      if (!allowAreaSelect) setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item')
    } finally {
      setPending(false)
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mt-2 flex h-9 w-full items-center gap-2 rounded-md border border-dashed border-line px-3 text-[13px] text-fg-3 transition hover:border-accent-line hover:text-accent-fg"
      >
        <Plus className="size-3.5" />
        Add to {PROJECT_AREA_LABELS[area]}
      </button>
    )
  }

  return (
    <form
      className="mt-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex flex-wrap gap-2">
        {allowAreaSelect ? (
          <select
            className="field w-auto"
            value={selectedArea}
            onChange={(event) => setSelectedArea(event.target.value as ProjectArea)}
            disabled={pending}
            aria-label="Category"
          >
            {PROJECT_AREAS.map((value) => (
              <option key={value} value={value}>
                {PROJECT_AREA_LABELS[value]}
              </option>
            ))}
          </select>
        ) : null}
        <input
          className="field min-w-0 flex-1"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={
            allowAreaSelect
              ? 'Add to the list'
              : `Add to ${PROJECT_AREA_LABELS[area].toLowerCase()}`
          }
          disabled={pending}
          autoFocus={!allowAreaSelect}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !allowAreaSelect) setEditing(false)
          }}
        />
        <button
          type="submit"
          className="btn shrink-0 px-3"
          disabled={pending || !title.trim()}
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>
      {showNotes ? (
        <input
          className="field mt-2"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Note, part number, waiting on…"
          disabled={pending}
        />
      ) : (
        <button
          type="button"
          className="mt-1.5 text-xs text-fg-3 hover:text-fg-2"
          onClick={() => setShowNotes(true)}
        >
          Add a note
        </button>
      )}
      {error ? <p className="mt-1.5 text-xs text-danger-fg">{error}</p> : null}
    </form>
  )
}
