import { Link, useRouter } from '@tanstack/react-router'
import { CarFront, Plus, Search, Star, Wrench } from 'lucide-react'
import { useMemo } from 'react'

import Drawer from '@/components/garage/Drawer'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import MaintenanceAlertRows, {
  SEVERITY_TONE,
  sortAlertsByUrgency,
} from '@/components/garage/MaintenanceAlertRows'
import PageShell from '@/components/garage/PageShell'
import VehicleForm from '@/components/garage/VehicleForm'
import VehicleModelCanvas from '@/components/garage/VehicleModelCanvas'
import { FEATURED_MODEL, paintColorFromName, specForVehicle } from '@/data/vehicleModels'
import {
  filterVehicles,
  uniqueVehicleTags,
  type CollectionFilters,
} from '@/lib/collectionFilters'
import { formatMiles } from '@/lib/format'
import {
  actionableAlerts,
  type MaintenanceAlert,
} from '@/lib/maintenanceAlerts'
import type { VehicleInput, VehicleSummary } from '@/lib/vehicleTypes'
import { createVehicle, setVehicleFavorite } from '@/server/vehicles'

type CollectionPageProps = {
  vehicles: VehicleSummary[]
  alerts: MaintenanceAlert[]
  filters: CollectionFilters
  onFiltersChange: (filters: CollectionFilters) => void
  addOpen: boolean
  onOpenAdd: () => void
  onCloseAdd: () => void
}

export default function CollectionPage({
  vehicles,
  alerts,
  filters,
  onFiltersChange,
  addOpen,
  onOpenAdd,
  onCloseAdd,
}: CollectionPageProps) {
  const router = useRouter()
  const { refreshAlerts } = useGarageAlerts()
  const visible = useMemo(
    () => filterVehicles(vehicles, filters),
    [vehicles, filters],
  )
  const tags = useMemo(() => uniqueVehicleTags(vehicles), [vehicles])

  async function toggleFavorite(vehicle: VehicleSummary) {
    await setVehicleFavorite({
      data: { id: vehicle.id, isFavorite: !vehicle.isFavorite },
    })
    await router.invalidate()
  }

  async function handleCreate(values: VehicleInput) {
    const { vehicle } = await createVehicle({ data: values })
    await router.invalidate()
    await refreshAlerts()
    await router.navigate({
      to: '/vehicles/$vehicleId',
      params: { vehicleId: vehicle.id },
    })
  }

  if (vehicles.length === 0) {
    return (
      <PageShell>
        <EmptyGarage onAdd={onOpenAdd} />
        <AddVehicleModal
          open={addOpen}
          onClose={onCloseAdd}
          onSubmit={handleCreate}
        />
      </PageShell>
    )
  }

  const counts = {
    favorite: vehicles.filter((vehicle) => vehicle.isFavorite).length,
    project: vehicles.filter((vehicle) => vehicle.isProject).length,
  }
  const filtering =
    Boolean(filters.query.trim()) ||
    filters.favorite ||
    filters.project ||
    Boolean(filters.tag)
  const due = actionableAlerts(alerts)
  const alertsByVehicle = groupAlerts(alerts)
  const ordered = [...visible].sort(
    (a, b) => urgency(alertsByVehicle.get(a.id)) - urgency(alertsByVehicle.get(b.id)),
  )
  const [featured, ...rest] = ordered
  const combinedMiles = vehicles.reduce((sum, vehicle) => sum + vehicle.mileage, 0)

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your garage</p>
          <h1 className="t-h1 mt-1">Collection</h1>
          <p className="t-meta mt-1">
            {vehicles.length} vehicle{vehicles.length === 1 ? '' : 's'}
            {counts.project ? ` · ${counts.project} active project${counts.project === 1 ? '' : 's'}` : ''}
            {` · ${combinedMiles.toLocaleString()} mi combined`}
          </p>
        </div>
        <div className="hidden gap-2 md:flex">
          <Link to="/service" search={{ log: true }} className="btn">
            <Wrench />
            Log service
          </Link>
        </div>
      </div>

      <AttentionBanner alerts={due} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start xl:gap-8">
        <section aria-label="Vehicles" className="min-w-0 space-y-5">
          <div className="space-y-3">
            <label className="field-icon md:max-w-md">
              <Search />
              <span className="sr-only">Filter vehicles</span>
              <input
                className="field"
                value={filters.query}
                onChange={(event) =>
                  onFiltersChange({ ...filters, query: event.target.value })
                }
                placeholder="Filter by year, make, model, tag…"
              />
            </label>
            <div className="chip-row -mr-4 md:mr-0 md:flex-wrap" role="group" aria-label="Filters">
              <button
                type="button"
                className="chip"
                aria-pressed={!filtering}
                onClick={() => onFiltersChange({ query: '', favorite: false, project: false, tag: undefined })}
              >
                All <span className="count">{vehicles.length}</span>
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={filters.favorite}
                onClick={() => onFiltersChange({ ...filters, favorite: !filters.favorite })}
              >
                <Star className="fill-favorite text-favorite" /> Favorites{' '}
                <span className="count">{counts.favorite}</span>
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={filters.project}
                onClick={() => onFiltersChange({ ...filters, project: !filters.project })}
              >
                Projects <span className="count">{counts.project}</span>
              </button>
              {tags.length > 0 ? <span className="chip-divider" aria-hidden /> : null}
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="chip chip-tag"
                  aria-pressed={filters.tag === tag}
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      tag: filters.tag === tag ? undefined : tag,
                    })
                  }
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {featured == null ? (
            <div className="card px-6 py-10 text-center">
              <p className="t-title">No vehicles match</p>
              <p className="t-meta mt-1">Try a different search or clear the filters.</p>
              <button
                type="button"
                className="btn mt-5"
                onClick={() => onFiltersChange({ query: '', favorite: false, project: false, tag: undefined })}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 md:gap-5">
              <VehicleCard
                vehicle={featured}
                alerts={alertsByVehicle.get(featured.id)}
                featured
                onToggleFavorite={() => void toggleFavorite(featured)}
              />
              {rest.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  alerts={alertsByVehicle.get(vehicle.id)}
                  onToggleFavorite={() => void toggleFavorite(vehicle)}
                />
              ))}
            </div>
          )}
        </section>

        <aside id="attention" aria-label="Needs attention" className="space-y-5 xl:sticky xl:top-21">
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="t-title">Needs attention</h2>
                <p className="t-meta">
                  {due.length ? `${due.length} to do` : 'Service is current'}
                  {alerts.length > due.length ? ` · ${alerts.length - due.length} need a first log` : ''}
                </p>
              </div>
              <Link to="/service" className="btn-ghost btn-sm">
                All service
              </Link>
            </div>
            <div className="p-3">
              <MaintenanceAlertRows
                alerts={alerts}
                emptyMessage="Nothing due. Every car is current."
              />
            </div>
          </section>
        </aside>
      </div>
      <AddVehicleModal
        open={addOpen}
        onClose={onCloseAdd}
        onSubmit={handleCreate}
      />
    </PageShell>
  )
}

const SEVERITY_ORDER = { overdue: 0, 'due-soon': 1, missing: 2 } as const

function groupAlerts(alerts: MaintenanceAlert[]) {
  const map = new Map<string, MaintenanceAlert[]>()
  for (const alert of sortAlertsByUrgency(alerts)) {
    const list = map.get(alert.vehicleId) ?? []
    list.push(alert)
    map.set(alert.vehicleId, list)
  }
  return map
}

function urgency(alerts?: MaintenanceAlert[]) {
  const top = alerts?.[0]
  return top ? SEVERITY_ORDER[top.severity] : 3
}

function AttentionBanner({ alerts }: { alerts: MaintenanceAlert[] }) {
  if (alerts.length === 0) return null
  const overdue = alerts.filter((alert) => alert.severity === 'overdue').length
  const soon = alerts.length - overdue
  const tone = overdue ? 'danger' : 'warning'
  return (
    <a href="#attention" className={`attn attn-${tone} xl:hidden`}>
      <span className={`status-dot status-dot-${tone}`} />
      <span className="min-w-0 flex-1">
        <span className="attn-title block">
          {alerts.length} service{alerts.length === 1 ? '' : 's'} need attention
        </span>
        <span className="attn-sub block">
          {overdue ? <b>{overdue} overdue</b> : null}
          {overdue && soon ? ' · ' : null}
          {soon ? (overdue ? `${soon} due soon` : <b>{soon} due soon</b>) : null}
        </span>
      </span>
      <span className="btn btn-sm">Review</span>
    </a>
  )
}

function VehicleCard({
  vehicle,
  alerts,
  featured = false,
  onToggleFavorite,
}: {
  vehicle: VehicleSummary
  alerts?: MaintenanceAlert[]
  featured?: boolean
  onToggleFavorite: () => void
}) {
  const top = alerts?.find((alert) => alert.severity !== 'missing') ?? null
  const tone = top ? SEVERITY_TONE[top.severity] : 'success'
  const statusLabel = top ? top.title : 'Service current'
  const paint = paintColorFromName(vehicle.color)
  const progress = vehicle.project
  const spec = featured ? specForVehicle(vehicle) : null
  const name = `${vehicle.make} ${vehicle.model}`

  return (
    <article
      className={`card card-link relative flex min-w-0 flex-col overflow-hidden ${
        featured ? 'md:col-span-2 md:grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : ''
      }`}
    >
      <div
        className={`relative aspect-video border-b border-line-subtle bg-[radial-gradient(ellipse_70%_70%_at_50%_40%,#20242a,var(--color-surface)_75%)] ${
          featured ? 'md:aspect-auto md:min-h-72 md:border-r md:border-b-0' : ''
        }`}
      >
        {spec ? (
          <VehicleModelCanvas spec={spec} color={paint} showControls={false} className="absolute inset-0 size-full" />
        ) : vehicle.imageUrl ? (
          <img src={vehicle.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-fg-3">
            <CarFront className="size-12 opacity-30" strokeWidth={1.25} />
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className={`badge badge-${tone} badge-dot max-w-full truncate shadow-1 backdrop-blur`}>{statusLabel}</span>
        </div>
      </div>
      <div className={`flex flex-1 flex-col gap-3 p-4 sm:px-5 sm:pb-5 ${featured ? 'md:justify-center md:gap-4 md:p-6' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="t-meta">
              {vehicle.year}
              {vehicle.trim ? ` · ${vehicle.trim}` : ''}
            </p>
            <h3 className={`truncate font-semibold leading-snug ${featured ? 'text-[1.375rem]' : 'text-base'}`}>
              <Link
                to="/vehicles/$vehicleId"
                params={{ vehicleId: vehicle.id }}
                className="after:absolute after:inset-0 after:content-['']"
              >
                {name}
              </Link>
            </h3>
          </div>
          <button
            type="button"
            className="icon-btn relative z-10 -mr-2 -mt-1"
            aria-label={vehicle.isFavorite ? `Remove ${name} from favorites` : `Favorite ${name}`}
            aria-pressed={vehicle.isFavorite}
            onClick={onToggleFavorite}
          >
            <Star className={vehicle.isFavorite ? 'fill-favorite text-favorite' : ''} />
          </button>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg-3">
          {vehicle.color ? (
            <span className="inline-flex items-center gap-1.5">
              <i className="swatch" style={{ background: paint ?? 'transparent' }} />
              {vehicle.color}
            </span>
          ) : null}
          <span className="tabular-nums">{formatMiles(vehicle.mileage)}</span>
          {vehicle.tags.slice(0, 2).map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        {progress && progress.total > 0 ? (
          <div>
            <div className="progress-meta">
              <span>Project · punch list</span>
              <strong>
                {progress.done} / {progress.total}
              </strong>
            </div>
            <div className="progress">
              <span style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
            </div>
            {featured && progress.nextTitle ? (
              <p className="t-meta mt-2">
                Next up: <span className="text-fg-2">{progress.nextTitle}</span>
                {progress.nextArea ? ` · ${progress.nextArea}` : ''}
              </p>
            ) : null}
          </div>
        ) : vehicle.isProject ? (
          <p className="t-meta">Project · nothing on the punch list yet</p>
        ) : null}
      </div>
    </article>
  )
}

function EmptyGarage({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="garage-panel overflow-hidden">
        <VehicleModelCanvas
          spec={FEATURED_MODEL}
          color={paintColorFromName('red')}
          className="h-72 w-full md:h-80"
        />
      </div>
      <div className="garage-panel px-8 py-12 text-center">
        <p className="label-caps">Collection</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Your garage is empty
        </h1>
        <p className="mt-3 text-sm text-garage-muted">
          Add a vehicle to start tracking mileage, photos, and service history.
        </p>
        <button type="button" onClick={onAdd} className="btn-primary mt-8">
          <Plus className="size-4" />
          Add vehicle
        </button>
      </div>
    </div>
  )
}

function AddVehicleModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (values: VehicleInput) => Promise<void>
}) {
  return (
    <Drawer open={open} onClose={onClose} hint="New vehicle" title="Add to garage">
      <VehicleForm
        open={open}
        entityId={open ? 'new-vehicle' : 'closed'}
        submitLabel="Add vehicle"
        onSubmit={onSubmit}
        onCancel={onClose}
      />
    </Drawer>
  )
}
