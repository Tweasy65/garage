import { Link, useRouter } from '@tanstack/react-router'

import PageShell from '@/components/garage/PageShell'
import ProjectBoard from '@/components/garage/ProjectBoard'
import ProjectListLayoutToggle, {
  useProjectListLayout,
  type ProjectListLayout,
} from '@/components/garage/ProjectListLayoutToggle'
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

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="t-h1">Projects</h1>
        <ProjectListLayoutToggle value={layout} onChange={setLayout} />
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
    <section className="card overflow-hidden" aria-label={label}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line-subtle px-4 py-4 md:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="truncate text-lg font-semibold leading-snug">
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: board.vehicle.id }}
              search={{ tab: 'project' }}
              className="hover:text-accent-fg"
            >
              {label}
            </Link>
          </h2>
          <p className="t-meta">
            {board.items.length ? `${done} of ${board.items.length} done` : 'Nothing on the list yet'}
          </p>
        </div>
        {board.items.length ? (
          <div className="progress w-40 max-sm:hidden" aria-hidden>
            <span style={{ width: `${pct}%` }} />
          </div>
        ) : null}
        <Link
          to="/projects/$vehicleId/cardboard"
          params={{ vehicleId: board.vehicle.id }}
          className="btn btn-sm"
        >
          Print cardboard
        </Link>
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
