import { useRouter } from '@tanstack/react-router'
import { Camera, RotateCw, Star } from 'lucide-react'
import { useMemo, useState } from 'react'

import { SEVERITY_TONE, sortAlertsByUrgency } from '@/components/garage/MaintenanceAlertRows'
import Modal from '@/components/garage/Modal'
import ServiceRowMenu from '@/components/garage/ServiceRowMenu'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import VehicleModelCanvas from '@/components/garage/VehicleModelCanvas'
import type { CameraView, CameraViewRequest } from '@/components/garage/VehicleModelViewer'
import VehicleThumb from '@/components/garage/VehicleThumb'
import { paintColorFromName, specForVehicle } from '@/data/vehicleModels'
import { activeSnoozes, computeMaintenanceAlerts, nextServiceDue } from '@/lib/maintenanceAlerts'
import { formatMiles } from '@/lib/format'
import type { VehicleDetail } from '@/lib/vehicleTypes'
import { snoozeServiceAlert } from '@/server/maintenance'
import { setVehicleFavorite, updateVehicleMileage } from '@/server/vehicles'

const VIEWS: { side: CameraView; name: string }[] = [
  { side: 'left', name: 'Left' },
  { side: 'right', name: 'Right' },
  { side: 'front', name: 'Front' },
  { side: 'back', name: 'Rear' },
]

/**
 * The top of a car's page: name and actions, the car itself, and beside it the odometer and
 * everything due for this car, each with its Log button.
 */
export default function VehicleHero({
  vehicle,
  onEdit,
  onLogService,
  onManageMedia,
}: {
  vehicle: VehicleDetail
  onEdit?: () => void
  onLogService?: () => void
  onManageMedia?: () => void
}) {
  const spec = specForVehicle(vehicle)
  const router = useRouter()
  const { refreshAlerts } = useGarageAlerts()
  const [view, setView] = useState<CameraViewRequest | null>(null)
  const [mileageOpen, setMileageOpen] = useState(false)
  const [mileageValue, setMileageValue] = useState(String(vehicle.mileage))
  const [mileageError, setMileageError] = useState<string | null>(null)
  const [mileagePending, setMileagePending] = useState(false)

  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model}`
  const photoCount = vehicle.assets.filter((asset) => asset.kind === 'image').length

  const { dueAlerts, next, snoozed } = useMemo(() => {
    const now = new Date()
    return {
      dueAlerts: sortAlertsByUrgency(
        computeMaintenanceAlerts([vehicle], { [vehicle.id]: vehicle.maintenance }, now),
      ),
      next: nextServiceDue(vehicle, vehicle.maintenance, now),
      snoozed: activeSnoozes(vehicle, vehicle.maintenance, now),
    }
  }, [vehicle])

  const facts = [
    vehicle.engineSize ?? vehicle.engineType,
    vehicle.transmission,
    vehicle.drivetrain,
    vehicle.mpgCity || vehicle.mpgHighway
      ? `${vehicle.mpgCity ?? '—'}/${vehicle.mpgHighway ?? '—'} mpg`
      : vehicle.fuelType,
  ].filter(Boolean)
  const paint = paintColorFromName(vehicle.color)

  function openMileage() {
    setMileageValue(String(vehicle.mileage))
    setMileageError(null)
    setMileageOpen(true)
  }

  async function unsnooze(key: string) {
    await snoozeServiceAlert({ data: { vehicleId: vehicle.id, key, days: null } })
    await router.invalidate()
    await refreshAlerts()
  }

  async function toggleFavorite() {
    await setVehicleFavorite({ data: { id: vehicle.id, isFavorite: !vehicle.isFavorite } })
    await router.invalidate()
  }

  async function saveMileage() {
    const next = Number(mileageValue.replace(/,/g, ''))
    if (!Number.isFinite(next) || next < 0) {
      setMileageError('Enter a valid odometer reading')
      return
    }
    if (next < vehicle.mileage) {
      const ok = window.confirm(
        `New mileage (${formatMiles(next)}) is lower than the current reading (${formatMiles(vehicle.mileage)}). Save anyway?`,
      )
      if (!ok) return
    }
    setMileagePending(true)
    setMileageError(null)
    try {
      await updateVehicleMileage({ data: { id: vehicle.id, mileage: next } })
      await router.invalidate()
      await refreshAlerts()
      setMileageOpen(false)
    } catch (err) {
      setMileageError(err instanceof Error ? err.message : 'Could not update mileage')
    } finally {
      setMileagePending(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="t-h1">{title}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-3">
            {paint ? (
              <i className="h-1.5 w-3 shrink-0 rounded-[2px] ring-1 ring-line-strong" style={{ background: paint }} aria-hidden />
            ) : null}
            {[vehicle.trim, vehicle.color].filter(Boolean).join(' · ')}
            {vehicle.licensePlate ? (
              <span className="font-mono text-[13px] tracking-wide text-fg-2">{vehicle.licensePlate}</span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          className={`icon-btn ${vehicle.isFavorite ? '' : 'text-fg-3'}`}
          aria-label={vehicle.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={vehicle.isFavorite}
          onClick={() => void toggleFavorite()}
        >
          <Star className={vehicle.isFavorite ? 'fill-favorite text-favorite' : ''} />
        </button>
        {onEdit ? (
          <button type="button" onClick={onEdit} className="btn">
            Edit
          </button>
        ) : null}
        {onLogService ? (
          <button type="button" onClick={onLogService} className="btn-primary">
            Log service
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section
          className="card relative min-h-64 overflow-hidden bg-[radial-gradient(ellipse_70%_70%_at_50%_45%,#20242a,var(--color-surface)_75%)] sm:min-h-80"
          aria-label={`${title} model`}
        >
          <div className="absolute inset-0">
            {spec ? (
              <VehicleModelCanvas spec={spec} color={paint} view={view} showControls={false} className="size-full" />
            ) : (
              <VehicleThumb src={vehicle.imageUrl} alt={title} className="size-full bg-transparent" iconClassName="size-14" />
            )}
          </div>
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-2">
            {spec ? (
              <>
                <div className="segmented" role="group" aria-label="Camera view">
                  {VIEWS.map((option) => (
                    <button
                      key={option.side}
                      type="button"
                      aria-pressed={view?.side === option.side}
                      onClick={() => setView({ side: option.side, at: Date.now() })}
                    >
                      {option.name}
                    </button>
                  ))}
                  <button type="button" aria-pressed={view === null} onClick={() => setView(null)}>
                    <RotateCw className="size-3.5" />
                    Spin
                  </button>
                </div>
              </>
            ) : null}
            <span className="flex-1" />
            {onManageMedia ? (
              <button type="button" onClick={onManageMedia} className="btn btn-sm">
                <Camera />
                {photoCount ? `${photoCount} photo${photoCount === 1 ? '' : 's'}` : 'Add photos'}
              </button>
            ) : null}
          </div>
        </section>

        <section className="card flex flex-col" aria-label="Odometer and due service">
          <div className="flex items-center gap-3 border-b border-line-subtle px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="t-meta">Odometer</p>
              <p className="mt-0.5 text-[22px] font-semibold tabular-nums">{formatMiles(vehicle.mileage)}</p>
            </div>
            <button type="button" className="btn" onClick={openMileage}>
              Update
            </button>
          </div>
          {dueAlerts.length > 0 ? (
            <ul className="divide-y divide-line-subtle border-b border-line-subtle">
              {dueAlerts.map((alert) => (
                <li key={alert.id} className="flex items-center gap-3 px-5 py-3">
                  <span
                    className={`status-dot ${alert.severity === 'missing' ? 'border-[1.5px] border-info bg-transparent' : `status-dot-${SEVERITY_TONE[alert.severity]}`}`}
                    aria-hidden
                  />
                  <p className="min-w-0 flex-1 truncate text-sm">
                    <span className="font-medium">{alert.service}</span>
                    <span
                      className={
                        alert.severity === 'overdue'
                          ? 'text-danger-fg'
                          : alert.severity === 'due-soon'
                            ? 'text-warning-fg'
                            : 'text-fg-3'
                      }
                    >
                      {' '}
                      · {alert.severity === 'missing' ? 'never logged' : alert.detail}
                    </span>
                  </p>
                  {onLogService ? (
                    <button type="button" className="btn btn-sm" onClick={onLogService}>
                      {alert.severity === 'missing' ? 'Add' : 'Log'}
                    </button>
                  ) : null}
                  <ServiceRowMenu alert={alert} schedule={vehicle.serviceSchedule} />
                </li>
              ))}
            </ul>
          ) : null}
          {next || snoozed.length > 0 || dueAlerts.length === 0 ? (
            <div className="space-y-1 border-b border-line-subtle px-5 py-3 text-[13px] text-fg-3">
              {next ? (
                <p className="truncate">
                  Next: <span className="text-fg-2">{next.service}</span> · {lowerFirst(next.detail)}
                </p>
              ) : dueAlerts.length === 0 ? (
                <p>Nothing due.</p>
              ) : null}
              {snoozed.map((item) => (
                <p key={item.key} className="truncate">
                  Snoozed: <span className="text-fg-2">{item.service}</span> until {formatShortDate(item.until)} ·{' '}
                  <button
                    type="button"
                    className="text-fg-2 underline decoration-line-strong underline-offset-2 hover:text-fg"
                    onClick={() => void unsnooze(item.key)}
                  >
                    Undo
                  </button>
                </p>
              ))}
            </div>
          ) : null}
          {facts.length > 0 ? (
            <p className="px-5 py-3 text-[13px] text-fg-3">{facts.join(' · ')}</p>
          ) : null}
        </section>
      </div>

      <Modal
        open={mileageOpen}
        onClose={() => setMileageOpen(false)}
        size="md"
        hint="Odometer"
        title="Update mileage"
      >
        <div className="space-y-4">
          <label className="block text-sm">
            <span className="eyebrow mb-2 block">Miles</span>
            <input
              type="number"
              min={0}
              step={1}
              className="field"
              value={mileageValue}
              onChange={(e) => setMileageValue(e.target.value)}
            />
          </label>
          {mileageError ? (
            <p className="text-sm text-danger-fg">{mileageError}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setMileageOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={mileagePending}
              onClick={() => void saveMileage()}
            >
              Save
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
