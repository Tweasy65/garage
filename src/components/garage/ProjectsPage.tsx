import { Link, useRouter } from '@tanstack/react-router'
import { ArrowRight, StickyNote } from 'lucide-react'

import PageShell from '@/components/garage/PageShell'
import ProjectBoard from '@/components/garage/ProjectBoard'
import ProjectListLayoutToggle, {
  useProjectListLayout,
  type ProjectListLayout,
} from '@/components/garage/ProjectListLayoutToggle'
import VehicleThumb from '@/components/garage/VehicleThumb'
import { openProjectCount, type ProjectArea } from '@/lib/projectItems'
import type { ProjectBoard as ProjectBoardData } from '@/lib/vehicleTypes'
import {
  addProjectItem,
  deleteProjectItem,
  reorderProjectItems,
  updateProjectItem,
} from '@/server/projectItems'

export default function ProjectsPage({ boards }: { boards: ProjectBoardData[] }) {
  const router = useRouter()
  const [layout, setLayout] = useProjectListLayout()

  async function refresh() {
    await router.invalidate()
  }

  if (boards.length === 0) {
    return (
      <PageShell>
        <div className="card px-8 py-12 text-center">
          <p className="eyebrow">Projects</p>
          <h1 className="t-h1 mt-3">No project cars yet</h1>
          <p className="t-meta mt-3">
            Edit a vehicle in Collection and check Project vehicle. Its cardboard
            list will show up here.
          </p>
          <Link to="/" className="btn-primary mt-8 inline-flex">
            Go to collection
          </Link>
        </div>
      </PageShell>
    )
  }

  const total = boards.reduce((sum, board) => sum + board.items.length, 0)
  const openTotal = boards.reduce(
    (sum, board) => sum + openProjectCount(board.items),
    0,
  )

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Active builds</p>
          <h1 className="t-h1 mt-1">Projects</h1>
          <p className="t-meta mt-1">Punch lists for every project car, grouped by area</p>
        </div>
        <ProjectListLayoutToggle value={layout} onChange={setLayout} />
      </div>
      <div className="grid grid-cols-3 gap-3 md:max-w-xl md:gap-4">
        <div className="stat">
          <span className="eyebrow block">Builds</span>
          <span className="stat-value block">{boards.length}</span>
        </div>
        <div className="stat">
          <span className="eyebrow block">Open</span>
          <span className="stat-value block">{openTotal}</span>
        </div>
        <div className="stat">
          <span className="eyebrow block">Done</span>
          <span className="stat-value block text-success-fg">{total - openTotal}</span>
        </div>
      </div>
      <div className="space-y-6">
        {boards.map((board) => (
          <ProjectVehicleCard
            key={board.vehicle.id}
            board={board}
            layout={layout}
            onRefresh={refresh}
          />
        ))}
      </div>
    </PageShell>
  )
}

function ProjectVehicleCard({
  board,
  layout,
  onRefresh,
}: {
  board: ProjectBoardData
  layout: ProjectListLayout
  onRefresh: () => Promise<void>
}) {
  const done = board.items.length - openProjectCount(board.items)
  const pct = board.items.length ? Math.round((done / board.items.length) * 100) : 0
  const label = `${board.vehicle.year} ${board.vehicle.make} ${board.vehicle.model}`

  async function handleAdd(input: {
    title: string
    notes?: string | null
    area: ProjectArea
  }) {
    await addProjectItem({
      data: { ...input, vehicleId: board.vehicle.id },
    })
    await onRefresh()
  }

  async function handleToggle(id: string, done: boolean) {
    await updateProjectItem({ data: { id, done } })
    await onRefresh()
  }

  async function handleDelete(id: string) {
    await deleteProjectItem({ data: { id } })
    await onRefresh()
  }

  async function handleReorder(orderedIds: string[]) {
    await reorderProjectItems({
      data: { vehicleId: board.vehicle.id, orderedIds },
    })
    await onRefresh()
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
    await onRefresh()
  }

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 border-b border-line-subtle p-4 md:px-5">
        <VehicleThumb
          src={board.vehicle.imageUrl}
          alt=""
          className="size-14 shrink-0 rounded-md"
        />
        <div className="min-w-0 flex-1 basis-56">
          <p className="t-meta">{board.vehicle.year}{board.vehicle.trim ? ` · ${board.vehicle.trim}` : ''}</p>
          <Link
            to="/vehicles/$vehicleId"
            params={{ vehicleId: board.vehicle.id }}
            search={{ tab: 'project' }}
            className="block truncate text-lg font-semibold leading-snug hover:text-accent-fg md:text-[1.375rem]"
          >
            {board.vehicle.make} {board.vehicle.model}
          </Link>
          <div className="mt-2 max-w-md">
            <div className="progress-meta">
              <span>
                <strong>{done}</strong> of {board.items.length} done
              </span>
              <strong>{pct}%</strong>
            </div>
            <div className="progress progress-lg">
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to="/projects/$vehicleId/cardboard"
            params={{ vehicleId: board.vehicle.id }}
            className="btn btn-sm"
          >
            <StickyNote />
            Cardboard
          </Link>
          <Link
            to="/vehicles/$vehicleId"
            params={{ vehicleId: board.vehicle.id }}
            search={{ tab: 'project' }}
            className="btn-ghost btn-sm"
            aria-label={`Open ${label}`}
          >
            Open
            <ArrowRight />
          </Link>
        </div>
      </div>
      <ProjectBoard
        items={board.items}
        layout={layout}
        onAdd={handleAdd}
        onToggle={handleToggle}
        onDelete={handleDelete}
        onReorder={handleReorder}
        onSaveDetails={handleSaveDetails}
      />
    </section>
  )
}
