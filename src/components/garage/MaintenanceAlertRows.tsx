import { CheckCircle2 } from 'lucide-react'
import { Link } from '@tanstack/react-router'

import type { AlertSeverity, MaintenanceAlert } from '@/lib/maintenanceAlerts'

export const SEVERITY_TONE: Record<AlertSeverity, 'danger' | 'warning' | 'info'> = {
  overdue: 'danger',
  'due-soon': 'warning',
  missing: 'info',
}

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  overdue: 'Overdue',
  'due-soon': 'Due soon',
  missing: 'No history',
}

const SEVERITY_RANK: Record<AlertSeverity, number> = { overdue: 0, 'due-soon': 1, missing: 2 }

export function sortAlertsByUrgency(alerts: MaintenanceAlert[]) {
  return [...alerts].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
}

type MaintenanceAlertRowsProps = {
  alerts: MaintenanceAlert[]
  emptyMessage?: string
  /** Kept for callers; every row now links to its car's service tab. */
  linkToVehicleService?: boolean
  onNavigate?: () => void
  /** Show the severity badge on wide screens. */
  showBadge?: boolean
  className?: string
}

/**
 * Alerts as actionable rows: a colored edge for severity, the status in bold, and a
 * button that opens the log form on that car.
 */
export default function MaintenanceAlertRows({
  alerts,
  emptyMessage = 'No alerts for this filter.',
  onNavigate,
  showBadge = false,
  className = 'flex flex-col gap-2',
}: MaintenanceAlertRowsProps) {
  if (alerts.length === 0) {
    return (
      <div className="flex items-center gap-2 px-1 py-2 text-sm text-fg-3">
        <CheckCircle2 className="size-4 shrink-0 text-success" />
        {emptyMessage}
      </div>
    )
  }

  return (
    <ul className={className}>
      {sortAlertsByUrgency(alerts).map((alert) => {
        const tone = SEVERITY_TONE[alert.severity]
        return (
          <li key={alert.id} className={`attn attn-${tone}`}>
            {showBadge ? (
              <span className={`badge badge-${tone} hidden lg:inline-flex`}>{SEVERITY_LABEL[alert.severity]}</span>
            ) : null}
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: alert.vehicleId }}
              search={{ tab: 'service' }}
              onClick={onNavigate}
              className="min-w-0 flex-1"
            >
              <p className="attn-title">{alert.title}</p>
              <p className="attn-sub truncate">
                <b>{alert.vehicleLabel}</b> · {alert.detail}
              </p>
            </Link>
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: alert.vehicleId }}
              search={{ tab: 'service', log: true }}
              onClick={onNavigate}
              className={`${alert.severity === 'overdue' ? 'btn-primary' : 'btn'} btn-sm`}
            >
              {alert.severity === 'missing' ? 'Add first' : 'Log'}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
