import { ChevronDown, Plus } from 'lucide-react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { useMemo } from 'react'

import MaintenanceAlertRows from '@/components/garage/MaintenanceAlertRows'
import MaintenanceForm from '@/components/garage/MaintenanceForm'
import MaintenanceList from '@/components/garage/MaintenanceList'
import Modal from '@/components/garage/Modal'
import PageShell from '@/components/garage/PageShell'
import ServiceStats, { RECENT_DAYS, isRecent } from '@/components/garage/ServiceStats'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import { MAINTENANCE_TYPES } from '@/data/vehicleCatalog'
import { paintColorFromName } from '@/data/vehicleModels'
import { formatMoney } from '@/lib/format'
import type { MaintenanceAlert } from '@/lib/maintenanceAlerts'
import type {
  MaintenanceInput,
  ServiceRecord,
  VehicleSummary,
} from '@/lib/vehicleTypes'
import { addMaintenanceRecord, deleteMaintenanceRecord, updateMaintenanceRecord } from '@/server/maintenance'

export type ServiceFilters = {
  status?: 'all' | 'overdue' | 'due-soon' | 'missing' | 'recent' | 'history'
  vehicle?: string
  type?: string
  log?: boolean
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'due-soon', label: 'Due soon' },
  { value: 'missing', label: 'Needs log' },
  { value: 'recent', label: `Last ${RECENT_DAYS}d` },
  { value: 'history', label: 'History' },
] as const

const STATUS_DOT: Partial<Record<NonNullable<ServiceFilters['status']>, 'danger' | 'warning' | 'info'>> = {
  overdue: 'danger',
  'due-soon': 'warning',
  missing: 'info',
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
  const status = filters.status ?? 'all'
  const vehicleId = filters.vehicle ?? ''
  const type = filters.type ?? ''

  const types = useMemo(() => {
    const extras = records
      .map((record) => record.type)
      .filter((name) => !(MAINTENANCE_TYPES as readonly string[]).includes(name))
    return [...MAINTENANCE_TYPES.filter((name) => name !== 'Other'), ...unique(extras)]
  }, [records])

  const showHistory = status === 'all' || status === 'history' || status === 'recent'
  const alertStatusFilter =
    status === 'overdue' || status === 'due-soon' || status === 'missing'

  const filteredAlerts = useMemo(() => {
    if (status === 'history' || status === 'recent') return []
    return alerts.filter((alert) => {
      if (status !== 'all' && alert.severity !== status) return false
      if (vehicleId && alert.vehicleId !== vehicleId) return false
      if (type && !alert.title.toLowerCase().includes(type.toLowerCase())) return false
      return true
    })
  }, [alerts, status, type, vehicleId])

  const filteredRecords = useMemo(() => {
    if (!showHistory) return []
    const now = new Date()
    return records.filter((record) => {
      if (vehicleId && record.vehicleId !== vehicleId) return false
      if (type && record.type !== type) return false
      if (status === 'recent' && !isRecent(record.date, now)) return false
      return true
    })
  }, [records, showHistory, status, type, vehicleId])

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId)

  const statsAlerts = useMemo(
    () => (vehicleId ? alerts.filter((alert) => alert.vehicleId === vehicleId) : alerts),
    [alerts, vehicleId],
  )
  const statsRecords = useMemo(
    () => (vehicleId ? records.filter((record) => record.vehicleId === vehicleId) : records),
    [records, vehicleId],
  )

  function setFilter(patch: Partial<ServiceFilters>) {
    const nextStatus = patch.status ?? filters.status ?? 'all'
    const nextVehicle = 'vehicle' in patch ? patch.vehicle : filters.vehicle
    const nextType = 'type' in patch ? patch.type : filters.type
    void navigate({
      search: {
        status: nextStatus === 'all' ? undefined : nextStatus,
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
        status: filters.status,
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

  const alertCounts = {
    overdue: statsAlerts.filter((alert) => alert.severity === 'overdue').length,
    'due-soon': statsAlerts.filter((alert) => alert.severity === 'due-soon').length,
    missing: statsAlerts.filter((alert) => alert.severity === 'missing').length,
  }
  const historyTotal = filteredRecords.reduce((sum, record) => sum + (record.costCents ?? 0), 0)

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{selectedVehicle ? `${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}` : 'All vehicles'}</p>
          <h1 className="t-h1 mt-1">Service</h1>
          <p className="t-meta mt-1">
            Maintenance schedule and history across {vehicles.length} vehicle{vehicles.length === 1 ? '' : 's'}
          </p>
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
          <ServiceStats
            alerts={statsAlerts}
            records={statsRecords}
            activeStatus={status}
            onSelectStatus={(next) => setFilter({ status: next === status ? 'all' : next })}
          />

          <div className="frame-toolbar grid grid-cols-[minmax(0,1fr)] md:flex">
            <div className="segmented" role="group" aria-label="Status">
              {STATUS_OPTIONS.map((option) => {
                const dot = STATUS_DOT[option.value]
                const count =
                  option.value === 'overdue' || option.value === 'due-soon' || option.value === 'missing'
                    ? alertCounts[option.value]
                    : null
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={status === option.value}
                    onClick={() => setFilter({ status: option.value })}
                  >
                    {dot ? <span className={`status-dot status-dot-${dot}`} /> : null}
                    {option.label}
                    {count ? <span className="count">{count}</span> : null}
                  </button>
                )
              })}
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="chip-row min-w-0 flex-1" role="group" aria-label="Vehicle">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={!vehicleId}
                  onClick={() => setFilter({ vehicle: '' })}
                >
                  All cars
                </button>
                {vehicles.map((vehicle) => (
                  <button
                    key={vehicle.id}
                    type="button"
                    className="chip"
                    aria-pressed={vehicleId === vehicle.id}
                    onClick={() => setFilter({ vehicle: vehicleId === vehicle.id ? '' : vehicle.id })}
                    title={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
                  >
                    <i
                      className="swatch"
                      style={{ background: paintColorFromName(vehicle.color) ?? 'transparent' }}
                    />
                    {vehicle.model}
                  </button>
                ))}
              </div>
              <label className="relative shrink-0">
                <span className="sr-only">Service type</span>
                <select
                  className={`chip w-32 appearance-none pr-8 md:w-auto ${type ? 'border-accent-line bg-accent-soft text-accent-fg' : ''}`}
                  value={type}
                  onChange={(e) => setFilter({ type: e.target.value })}
                >
                  <option value="">Type: Any</option>
                  {types.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" />
              </label>
            </div>
          </div>

          {status === 'all' || alertStatusFilter ? (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2 className="t-h3">Up next</h2>
                  <p className="t-meta">Sorted by urgency · log one to clear it</p>
                </div>
              </div>
              <div className="p-3">
                <MaintenanceAlertRows
                  alerts={filteredAlerts}
                  showBadge
                  className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
                  emptyMessage={
                    status === 'missing'
                      ? 'Every tracked interval has a first log.'
                      : 'Nothing due for this filter.'
                  }
                />
              </div>
            </section>
          ) : null}

          {showHistory ? (
            <section className="card overflow-hidden">
              <div className="card-head">
                <div>
                  <h2 className="t-h3">History</h2>
                  <p className="t-meta">
                    {filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'}
                    {historyTotal ? ` · ${formatMoney(historyTotal)?.replace(/\.00$/, '')}` : ''}
                  </p>
                </div>
              </div>
              <MaintenanceList
                records={filteredRecords}
                showVehicle={!vehicleId}
                onDelete={handleDelete}
                onUpdate={handleUpdate}
              />
            </section>
          ) : null}
        </>
      )}

      <Modal
        open={Boolean(filters.log)}
        onClose={() =>
          void navigate({
            search: {
              status: filters.status,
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
                status: filters.status,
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
