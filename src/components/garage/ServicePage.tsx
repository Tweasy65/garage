import { ChevronDown, Plus } from 'lucide-react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { useMemo } from 'react'

import { SEVERITY_TONE, sortAlertsByUrgency } from '@/components/garage/MaintenanceAlertRows'
import ServiceRowMenu from '@/components/garage/ServiceRowMenu'
import MaintenanceForm from '@/components/garage/MaintenanceForm'
import MaintenanceList from '@/components/garage/MaintenanceList'
import Modal from '@/components/garage/Modal'
import PageShell from '@/components/garage/PageShell'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import { MAINTENANCE_TYPES } from '@/data/vehicleCatalog'
import { formatMoney } from '@/lib/format'
import type { MaintenanceAlert } from '@/lib/maintenanceAlerts'
import type {
  MaintenanceInput,
  ServiceRecord,
  VehicleSummary,
} from '@/lib/vehicleTypes'
import { addMaintenanceRecord, deleteMaintenanceRecord, updateMaintenanceRecord } from '@/server/maintenance'

export type ServiceFilters = {
  vehicle?: string
  type?: string
  log?: boolean
}

type ServicePageProps = {
  vehicles: VehicleSummary[]
  alerts: MaintenanceAlert[]
  records: ServiceRecord[]
  filters: ServiceFilters
}

export default function ServicePage({
  vehicles,
  alerts,
  records,
  filters,
}: ServicePageProps) {
  const navigate = useNavigate({ from: '/service' })
  const router = useRouter()
  const { refreshAlerts } = useGarageAlerts()
  const vehicleId = filters.vehicle ?? ''
  const type = filters.type ?? ''

  const types = useMemo(() => {
    const extras = records
      .map((record) => record.type)
      .filter((name) => !(MAINTENANCE_TYPES as readonly string[]).includes(name))
    return [...MAINTENANCE_TYPES.filter((name) => name !== 'Other'), ...unique(extras)]
  }, [records])

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId)
  const vehicleAlerts = vehicleId ? alerts.filter((alert) => alert.vehicleId === vehicleId) : alerts
  const due = sortAlertsByUrgency(vehicleAlerts.filter((alert) => alert.severity !== 'missing'))
  const neverLogged = vehicleAlerts.filter((alert) => alert.severity === 'missing')

  const filteredRecords = useMemo(
    () =>
      records.filter((record) => {
        if (vehicleId && record.vehicleId !== vehicleId) return false
        if (type && record.type !== type) return false
        return true
      }),
    [records, type, vehicleId],
  )

  const year = new Date().getFullYear()
  const thisYear = records.filter(
    (record) =>
      new Date(record.date).getFullYear() === year && (!vehicleId || record.vehicleId === vehicleId),
  )
  const spentThisYear = thisYear.reduce((sum, record) => sum + (record.costCents ?? 0), 0)

  function setFilter(patch: Partial<ServiceFilters>) {
    const nextVehicle = 'vehicle' in patch ? patch.vehicle : filters.vehicle
    const nextType = 'type' in patch ? patch.type : filters.type
    void navigate({
      search: {
        vehicle: emptyToUndef(nextVehicle),
        type: emptyToUndef(nextType),
      },
      replace: true,
    })
  }

  async function afterGarageChange() {
    await router.invalidate()
    await refreshAlerts()
  }

  async function handleAdd(values: MaintenanceInput) {
    await addMaintenanceRecord({ data: values })
    await afterGarageChange()
    await navigate({
      search: {
        vehicle: filters.vehicle,
        type: filters.type,
      },
      replace: true,
    })
  }

  async function handleDelete(id: string) {
    await deleteMaintenanceRecord({ data: { id } })
    await afterGarageChange()
  }

  async function handleUpdate(id: string, values: MaintenanceInput) {
    await updateMaintenanceRecord({ data: { ...values, id } })
    await afterGarageChange()
  }

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h1">Service</h1>
          {thisYear.length > 0 ? (
            <p className="t-meta mt-1">
              {formatMoney(spentThisYear)?.replace(/\.00$/, '') ?? '$0'} spent this year across {thisYear.length} job
              {thisYear.length === 1 ? '' : 's'}
              {selectedVehicle ? ` on the ${selectedVehicle.make} ${selectedVehicle.model}` : ''}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={vehicles.length === 0}
          onClick={() =>
            void navigate({
              search: { ...filters, log: true },
            })
          }
        >
          <Plus />
          Log service
        </button>
      </div>

      {vehicles.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="t-title">No vehicles yet</p>
          <p className="t-meta mt-1">Add a vehicle before logging service.</p>
          <Link to="/" search={{ add: true }} className="btn-primary mt-5">
            <Plus />
            Add vehicle
          </Link>
        </div>
      ) : (
        <>
          {due.length > 0 || neverLogged.length > 0 ? (
            <section className="card" aria-labelledby="due-heading">
              <h2 id="due-heading" className="px-5 py-3.5 text-base font-semibold">
                Due {due.length > 0 ? <span className="font-normal text-fg-3">· {due.length}</span> : null}
              </h2>
              {due.length > 0 ? (
                <ul className="divide-y divide-line-subtle border-t border-line-subtle">
                  {due.map((alert) => (
                    <li
                      key={alert.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 md:grid-cols-[13rem_minmax(0,1fr)_auto]"
                    >
                      <Link
                        to="/vehicles/$vehicleId"
                        params={{ vehicleId: alert.vehicleId }}
                        className="col-span-2 truncate font-semibold hover:text-accent-fg md:col-span-1"
                      >
                        {alert.vehicleLabel}
                      </Link>
                      <p className="flex min-w-0 items-center gap-2.5 text-sm">
                        <span className={`status-dot status-dot-${SEVERITY_TONE[alert.severity]}`} aria-hidden />
                        <span className="truncate">
                          {alert.service}{' '}
                          <span className={alert.severity === 'overdue' ? 'text-danger-fg' : 'text-warning-fg'}>
                            · {alert.detail}
                          </span>
                        </span>
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to="/vehicles/$vehicleId"
                          params={{ vehicleId: alert.vehicleId }}
                          search={{ tab: 'service', log: true }}
                          className="btn btn-sm"
                          aria-label={`Log ${alert.service} for ${alert.vehicleLabel}`}
                        >
                          Log
                        </Link>
                        <ServiceRowMenu
                          alert={alert}
                          schedule={vehicles.find((vehicle) => vehicle.id === alert.vehicleId)?.serviceSchedule}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              {neverLogged.length > 0 ? (
                <p className="border-t border-line-subtle px-5 py-3 text-[13px] text-fg-3">
                  Never logged:{' '}
                  {neverLogged.map((alert, index) => (
                    <span key={alert.id}>
                      {index > 0 ? ', ' : ''}
                      <Link
                        to="/vehicles/$vehicleId"
                        params={{ vehicleId: alert.vehicleId }}
                        search={{ tab: 'service', log: true }}
                        className="text-fg-2 underline decoration-line-strong underline-offset-2 hover:text-accent-fg"
                      >
                        {shortLabel(alert.vehicleLabel)} {alert.service.toLowerCase()}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
            </section>
          ) : null}

          <section className="card overflow-hidden" aria-labelledby="history-heading">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
              <h2 id="history-heading" className="flex-1 text-base font-semibold">
                History
              </h2>
              <FilterSelect
                label="Car"
                value={vehicleId}
                onChange={(next) => setFilter({ vehicle: next })}
                options={[
                  { value: '', label: 'All cars' },
                  ...vehicles.map((vehicle) => ({
                    value: vehicle.id,
                    label: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
                  })),
                ]}
              />
              <FilterSelect
                label="Type"
                value={type}
                onChange={(next) => setFilter({ type: next })}
                options={[{ value: '', label: 'Any' }, ...types.map((name) => ({ value: name, label: name }))]}
              />
            </div>
            <MaintenanceList
              records={filteredRecords}
              showVehicle={!vehicleId}
              onDelete={handleDelete}
              onUpdate={handleUpdate}
            />
          </section>
        </>
      )}

      <Modal
        open={Boolean(filters.log)}
        onClose={() =>
          void navigate({
            search: {
              vehicle: filters.vehicle,
              type: filters.type,
            },
            replace: true,
          })
        }
        hint="Maintenance"
        title="Log service"
      >
        <MaintenanceForm
          vehicleId={selectedVehicle?.id}
          vehicles={vehicles.map((vehicle) => ({
            id: vehicle.id,
            label: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
            mileage: vehicle.mileage,
          }))}
          defaultMileage={selectedVehicle?.mileage}
          onSubmit={handleAdd}
          onCancel={() =>
            void navigate({
              search: {
                vehicle: filters.vehicle,
                type: filters.type,
              },
              replace: true,
            })
          }
        />
      </Modal>
    </PageShell>
  )
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

function emptyToUndef(value?: string) {
  return value ? value : undefined
}

/** "1995 Jeep Cherokee" → "Jeep Cherokee": the year adds nothing in a run-on sentence. */
function shortLabel(label: string) {
  return label.replace(/^\d{4}\s+/, '')
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-fg-3">
      {label}
      <span className="relative">
        <select
          className="h-8 max-w-48 appearance-none rounded-md border border-line bg-raised pr-8 pl-2.5 text-[13px] font-medium text-fg transition hover:border-line-strong"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" />
      </span>
    </label>
  )
}
