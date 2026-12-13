import { Link } from '@tanstack/react-router'

import { useGarageAlerts } from '@/components/garage/garageAlertsContext'

export type VehicleDetailTab = 'specs' | 'project' | 'service' | 'diagnostics' | 'media'

type VehicleDetailTabsProps = {
  vehicleId: string
  active: VehicleDetailTab
  isProject?: boolean
  /** Punch-list progress shown on the Project tab. */
  project?: { done: number; total: number }
  search?: {
    edit?: boolean
    log?: boolean
  }
}

export function parseVehicleDetailTab(value: unknown): VehicleDetailTab {
  if (value === 'alerts') return 'service'
  if (
    value === 'project' ||
    value === 'service' ||
    value === 'diagnostics' ||
    value === 'media'
  ) {
    return value
  }
  if (value === 'overview') return 'specs'
  return 'specs'
}

export default function VehicleDetailTabs({
  vehicleId,
  active,
  isProject,
  project,
  search,
}: VehicleDetailTabsProps) {
  const { openAlerts } = useGarageAlerts()
  const vehicleAlerts = openAlerts.filter((alert) => alert.vehicleId === vehicleId)
  const overdue = vehicleAlerts.some((alert) => alert.severity === 'overdue')
  const tabs: { id: VehicleDetailTab; label: string }[] = [
    { id: 'specs', label: 'Specs' },
    ...(isProject ? [{ id: 'project' as const, label: 'Project' }] : []),
    { id: 'service', label: 'Service' },
    { id: 'diagnostics', label: 'Diagnostics' },
    { id: 'media', label: 'Media' },
  ]

  return (
    <div
      className="tabs"
      role="tablist"
      aria-label="Vehicle sections"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to="/vehicles/$vehicleId"
          params={{ vehicleId }}
          search={{
            tab: tab.id === 'specs' ? undefined : tab.id,
            edit: tab.id === active ? search?.edit : undefined,
            log: tab.id === active ? search?.log : undefined,
          }}
          replace
          id={`tab-${tab.id}`}
          role="tab"
          aria-selected={active === tab.id}
          className="tab"
        >
          {tab.label}
          {tab.id === 'project' && project?.total ? (
            <span className="badge">{project.done}/{project.total}</span>
          ) : null}
          {tab.id === 'service' && vehicleAlerts.length ? (
            <span className={`badge ${overdue ? 'badge-danger' : 'badge-warning'}`}>{vehicleAlerts.length}</span>
          ) : null}
        </Link>
      ))}
    </div>
  )
}
