import { Link, useRouter } from '@tanstack/react-router'
import { Plus, Star, X } from 'lucide-react'
import { useMemo } from 'react'

import Drawer from '@/components/garage/Drawer'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import {
  SEVERITY_TONE,
  sortAlertsByUrgency,
} from '@/components/garage/MaintenanceAlertRows'
import PageShell from '@/components/garage/PageShell'
import VehicleForm from '@/components/garage/VehicleForm'
import VehicleModelCanvas from '@/components/garage/VehicleModelCanvas'
import { FEATURED_MODEL, paintColorFromName, specForVehicle } from '@/data/vehicleModels'
import { filterVehicles, type CollectionFilters } from '@/lib/collectionFilters'
import { formatMiles } from '@/lib/format'
import type { MaintenanceAlert } from '@/lib/maintenanceAlerts'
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

  const clearFilters = () =>
    onFiltersChange({ query: '', favorite: false, project: false, tag: undefined })
  const query = filters.query.trim()
  const filterLabel = query
    ? `\u201c${query}\u201d`
    : filters.tag
      ? `#${filters.tag}`
      : filters.favorite
        ? 'Favorites'
        : filters.project
          ? 'Projects'
          : null
  const alertsByVehicle = groupAlerts(alerts)
  const ordered = [...visible].sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`),
  )
  const [featured, ...rest] = ordered

  return (
    <PageShell>
      <h1 className="sr-only">Collection</h1>
      {filterLabel ? (
        <button type="button" className="chip" aria-pressed aria-label="Clear filter" onClick={clearFilters}>
          {filterLabel}
          <X />
        </button>
      ) : null}

      {featured == null ? (
        <div className="card px-6 py-10 text-center">
          <p className="t-title">No vehicles match</p>
          <button type="button" className="btn mt-5" onClick={clearFilters}>
            Show all
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <VehicleCard
            vehicle={featured}
            alert={dueAlert(alertsByVehicle.get(featured.id))}
            onToggleFavorite={() => void toggleFavorite(featured)}
          />
          {rest.length > 0 ? (
            <ul className="card divide-y divide-line-subtle" aria-label="More vehicles">
              {rest.map((vehicle) => (
                <VehicleRow
                  key={vehicle.id}
                  vehicle={vehicle}
                  alert={dueAlert(alertsByVehicle.get(vehicle.id))}
                  onToggleFavorite={() => void toggleFavorite(vehicle)}
                />
              ))}
            </ul>
          ) : null}
        </div>
      )}
      <AddVehicleModal
        open={addOpen}
        onClose={onCloseAdd}
        onSubmit={handleCreate}
      />
    </PageShell>
  )
}

function groupAlerts(alerts: MaintenanceAlert[]) {
  const map = new Map<string, MaintenanceAlert[]>()
  for (const alert of sortAlertsByUrgency(alerts)) {
    const list = map.get(alert.vehicleId) ?? []
    list.push(alert)
    map.set(alert.vehicleId, list)
  }
  return map
}

/** The one alert worth showing on a card: the most urgent overdue or due-soon item. */
function dueAlert(alerts?: MaintenanceAlert[]) {
  return alerts?.find((alert) => alert.severity !== 'missing') ?? null
}

type VehicleItemProps = {
  vehicle: VehicleSummary
  alert: MaintenanceAlert | null
  onToggleFavorite: () => void
}

/** The featured car: 3D model (or photo) beside its name, due service and punch list. */
function VehicleCard({ vehicle, alert, onToggleFavorite }: VehicleItemProps) {
  const paint = paintColorFromName(vehicle.color)
  const spec = specForVehicle(vehicle)

  return (
    <article className="card card-link group relative grid min-w-0 overflow-hidden md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="relative aspect-[2/1] border-b border-line-subtle bg-[radial-gradient(ellipse_70%_70%_at_50%_40%,#20242a,var(--color-surface)_75%)] md:aspect-auto md:min-h-64 md:border-r md:border-b-0">
        {spec ? (
          <VehicleModelCanvas spec={spec} color={paint} showControls={false} className="absolute inset-0 size-full" />
        ) : vehicle.imageUrl ? (
          <img src={vehicle.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : null}
      </div>
      <div className="flex flex-col gap-4 p-4 sm:p-5 md:p-6 [&>:last-child]:md:mt-auto">
        <VehicleTitle vehicle={vehicle} large onToggleFavorite={onToggleFavorite} />
        {alert ? (
          <DueLine vehicle={vehicle} alert={alert} className="border-t border-line-subtle pt-4" />
        ) : vehicle.nextService ? (
          <NextServiceLine vehicle={vehicle} className="border-t border-line-subtle pt-4" />
        ) : null}
        <PunchLine vehicle={vehicle} />
      </div>
    </article>
  )
}

/** Every other car: one dense row. Columns line up on desktop, stack on phones. */
function VehicleRow({ vehicle, alert, onToggleFavorite }: VehicleItemProps) {
  return (
    <li className="group relative grid gap-2 px-4 py-3.5 transition-colors hover:bg-raised sm:px-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-6 md:pr-14">
      <VehicleTitle vehicle={vehicle} inRow onToggleFavorite={onToggleFavorite} />
      {alert ? (
        <DueLine vehicle={vehicle} alert={alert} />
      ) : vehicle.nextService ? (
        <NextServiceLine vehicle={vehicle} />
      ) : (
        <span className="hidden md:block" />
      )}
      <PunchLine vehicle={vehicle} />
    </li>
  )
}

function VehicleTitle({
  vehicle,
  large = false,
  inRow = false,
  onToggleFavorite,
}: {
  vehicle: VehicleSummary
  large?: boolean
  /** In a list row the star moves to the row's far right on desktop. */
  inRow?: boolean
  onToggleFavorite: () => void
}) {
  const paint = paintColorFromName(vehicle.color)
  const name = `${vehicle.year} ${vehicle.make} ${vehicle.model}`
  return (
    <div className="flex min-w-0 items-start gap-2">
      <div className="min-w-0 flex-1">
        <h3 className={`truncate font-semibold leading-snug ${large ? 'text-[1.375rem]' : 'text-[15px]'}`}>
          <Link
            to="/vehicles/$vehicleId"
            params={{ vehicleId: vehicle.id }}
            className="after:absolute after:inset-0 after:content-['']"
          >
            {name}
          </Link>
        </h3>
        <p className="t-meta flex items-center gap-1.5 tabular-nums">
          {paint ? (
            <i
              className="h-1.5 w-3 shrink-0 rounded-[2px] ring-1 ring-line-strong"
              style={{ background: paint }}
              title={vehicle.color ?? undefined}
            />
          ) : null}
          {vehicle.trim ? `${vehicle.trim} · ` : ''}
          {formatMiles(vehicle.mileage)}
        </p>
      </div>
      <button
        type="button"
        className={`icon-btn relative z-10 -my-1 ${inRow ? 'md:absolute md:top-1/2 md:right-3 md:my-0 md:-translate-y-1/2' : ''} ${
          vehicle.isFavorite
            ? ''
            : 'text-fg-disabled md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100'
        }`}
        aria-label={vehicle.isFavorite ? `Remove ${name} from favorites` : `Favorite ${name}`}
        aria-pressed={vehicle.isFavorite}
        onClick={onToggleFavorite}
      >
        <Star className={vehicle.isFavorite ? 'fill-favorite text-favorite' : ''} />
      </button>
    </div>
  )
}

function DueLine({
  vehicle,
  alert,
  className = '',
}: {
  vehicle: VehicleSummary
  alert: MaintenanceAlert
  className?: string
}) {
  return (
    <div className={`relative z-10 flex min-w-0 items-center gap-3 ${className}`}>
      <span className={`status-dot status-dot-${SEVERITY_TONE[alert.severity]}`} aria-hidden />
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="font-medium">{alert.service}</span>
        <span className={alert.severity === 'overdue' ? 'text-danger-fg' : 'text-warning-fg'}>
          {' '}
          · {alert.detail}
        </span>
      </p>
      <Link
        to="/vehicles/$vehicleId"
        params={{ vehicleId: vehicle.id }}
        search={{ tab: 'service', log: true }}
        className="btn btn-sm -my-1"
        aria-label={`Log ${alert.service} for ${vehicle.make} ${vehicle.model}`}
      >
        Log
      </Link>
    </div>
  )
}

/** Nothing due: when the next service comes up, quietly. */
function NextServiceLine({ vehicle, className = '' }: { vehicle: VehicleSummary; className?: string }) {
  const next = vehicle.nextService
  if (!next) return null
  return (
    <p className={`min-w-0 truncate text-[13px] text-fg-3 ${className}`}>
      Next: <span className="text-fg-2">{next.service}</span> · {next.detail.charAt(0).toLowerCase() + next.detail.slice(1)}
    </p>
  )
}

function PunchLine({ vehicle }: { vehicle: VehicleSummary }) {
  const progress = vehicle.project
  if (!progress || progress.total === 0) return null
  return (
    <div className="flex min-w-0 items-center gap-3 text-[13px]">
      <p className="min-w-0 flex-1 truncate text-fg-3">
        {progress.nextTitle ? (
          <>
            Next: <span className="text-fg-2">{progress.nextTitle}</span>
          </>
        ) : (
          'Punch list done'
        )}
      </p>
      <span className="tabular-nums text-fg-2">
        {progress.done}/{progress.total}
      </span>
    </div>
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
