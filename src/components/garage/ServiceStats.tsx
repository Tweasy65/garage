import { useMemo } from 'react'

import type { MaintenanceAlert } from '@/lib/maintenanceAlerts'
import type { ServiceRecord } from '@/lib/vehicleTypes'

export const RECENT_DAYS = 90
const DAY_MS = 86_400_000

export type StatFilter = 'overdue' | 'due-soon' | 'missing' | 'recent'

type ServiceStatsProps = {
  alerts: MaintenanceAlert[]
  records: ServiceRecord[]
  activeStatus?: string
  onSelectStatus?: (status: StatFilter) => void
}

export function isRecent(date: string, now: Date) {
  return time(date) >= now.getTime() - RECENT_DAYS * DAY_MS
}

/** Four tiles: the two urgent ones are status-colored and double as filters. */
export default function ServiceStats({
  alerts,
  records,
  activeStatus,
  onSelectStatus,
}: ServiceStatsProps) {
  const stats = useMemo(() => computeStats(records, new Date()), [records])
  const overdue = alerts.filter((alert) => alert.severity === 'overdue').length
  const dueSoon = alerts.filter((alert) => alert.severity === 'due-soon').length
  const missing = alerts.filter((alert) => alert.severity === 'missing')
  const needService = overdue + dueSoon

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4" aria-label="Service summary">
      <StatTile
        label="Need service"
        dot={overdue ? 'danger' : dueSoon ? 'warning' : 'success'}
        value={String(needService)}
        valueClass={overdue ? 'text-danger-fg' : dueSoon ? 'text-warning-fg' : ''}
        sub={
          needService
            ? [overdue ? `${overdue} overdue` : null, dueSoon ? `${dueSoon} due soon` : null]
                .filter(Boolean)
                .join(' · ')
            : 'Everything is current'
        }
        filter={overdue ? 'overdue' : 'due-soon'}
        activeStatus={activeStatus}
        onSelect={needService ? onSelectStatus : undefined}
      />
      <StatTile
        label="Needs first log"
        dot={missing.length ? 'info' : undefined}
        value={String(missing.length)}
        valueClass={missing.length ? 'text-info-fg' : ''}
        sub={missing.length === 1 ? missing[0].title : missing.length ? 'Intervals without history' : 'Every interval tracked'}
        filter="missing"
        activeStatus={activeStatus}
        onSelect={missing.length ? onSelectStatus : undefined}
      />
      <StatTile
        label={`Last ${RECENT_DAYS} days`}
        value={String(stats.recent)}
        sub={stats.sinceLast}
        filter="recent"
        activeStatus={activeStatus}
        onSelect={onSelectStatus}
      />
      <StatTile label="Spent this year" value={stats.thisYear} sub={stats.average} />
    </section>
  )
}

function StatTile({
  label,
  value,
  sub,
  dot,
  valueClass = '',
  filter,
  activeStatus,
  onSelect,
}: {
  label: string
  value: string
  sub: string
  dot?: 'danger' | 'warning' | 'success' | 'info'
  valueClass?: string
  filter?: StatFilter
  activeStatus?: string
  onSelect?: (status: StatFilter) => void
}) {
  const body = (
    <>
      <span className="eyebrow flex items-center gap-2">
        {dot ? <span className={`status-dot status-dot-${dot}`} /> : null}
        <span className="truncate">{label}</span>
      </span>
      <span className={`stat-value block ${valueClass}`}>{value}</span>
      <span className="stat-sub block">{sub}</span>
    </>
  )
  if (!filter || !onSelect) {
    return <div className="stat min-w-0">{body}</div>
  }
  const active = activeStatus === filter
  return (
    <button
      type="button"
      className="stat min-w-0"
      aria-pressed={active}
      title={active ? 'Click to clear the filter' : 'Click to filter'}
      onClick={() => onSelect(filter)}
    >
      {body}
    </button>
  )
}

function computeStats(records: ServiceRecord[], now: Date) {
  const recent = records.filter((record) => isRecent(record.date, now)).length
  const costed = records.filter((record) => record.costCents != null)
  const year = now.getFullYear()
  const yearRecords = costed.filter((record) => new Date(record.date).getFullYear() === year)
  const thisYear = sum(yearRecords.map((record) => record.costCents ?? 0))
  const total = sum(costed.map((record) => record.costCents ?? 0))
  const average = costed.length ? Math.round(total / costed.length) : null
  const last = [...records].sort((a, b) => time(b.date) - time(a.date))[0]
  const daysSinceLast = last ? Math.max(0, Math.floor((now.getTime() - time(last.date)) / DAY_MS)) : null

  return {
    recent,
    thisYear: dollars(thisYear),
    average: average != null ? `avg ${dollars(average)} / service` : 'No costs logged yet',
    sinceLast:
      daysSinceLast == null
        ? 'No services logged'
        : daysSinceLast === 0
          ? 'last one today'
          : `last one ${daysSinceLast}d ago`,
  }
}

function dollars(cents: number) {
  return (cents / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
}

function time(value: string) {
  return new Date(value).getTime()
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}
