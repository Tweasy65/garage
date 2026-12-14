import { useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'

import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import {
  SERVICE_RULES,
  intervalFor,
  type ServiceKey,
  type ServiceSchedule,
} from '@/lib/maintenanceAlerts'
import { updateServiceSchedule } from '@/server/maintenance'

type Row = { track: boolean; miles: string; months: string }

function rowsFrom(schedule: ServiceSchedule): Record<ServiceKey, Row> {
  const rows = {} as Record<ServiceKey, Row>
  for (const rule of SERVICE_RULES) {
    const custom = schedule[rule.key]
    const interval = intervalFor(rule, schedule)
    const shown = interval ?? { miles: custom?.miles ?? rule.miles, months: custom?.months ?? rule.months }
    rows[rule.key] = {
      track: interval != null,
      miles: shown.miles == null ? '' : String(shown.miles),
      months: shown.months == null ? '' : String(shown.months),
    }
  }
  return rows
}

function toNumber(value: string) {
  const n = Number(value.replace(/,/g, ''))
  return value.trim() && Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

function isDefault(rule: (typeof SERVICE_RULES)[number], row: Row) {
  return toNumber(row.miles) === rule.miles && toNumber(row.months) === rule.months
}

function describe(miles: number | null, months: number | null) {
  return [miles != null ? `${miles.toLocaleString()} mi` : null, months != null ? `${months} mo` : null]
    .filter(Boolean)
    .join(' or ')
}

/**
 * How often each service comes due on this car. A classic that sits most of the year and a
 * daily driver shouldn't share one oil interval.
 */
export default function ServiceScheduleEditor({
  vehicleId,
  schedule,
}: {
  vehicleId: string
  schedule: ServiceSchedule
}) {
  const router = useRouter()
  const { refreshAlerts } = useGarageAlerts()
  const saved = useMemo(() => rowsFrom(schedule), [schedule])
  const [rows, setRows] = useState(saved)
  useEffect(() => setRows(saved), [saved])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = JSON.stringify(rows) !== JSON.stringify(saved)

  function update(key: ServiceKey, patch: Partial<Row>) {
    setRows((current) => ({ ...current, [key]: { ...current[key], ...patch } }))
  }

  async function save() {
    const next: ServiceSchedule = {}
    for (const rule of SERVICE_RULES) {
      const row = rows[rule.key]
      next[rule.key] = { miles: toNumber(row.miles), months: toNumber(row.months), ...(row.track ? {} : { off: true }) }
    }
    setPending(true)
    setError(null)
    try {
      await updateServiceSchedule({ data: { vehicleId, schedule: next } })
      await router.invalidate()
      await refreshAlerts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the schedule')
    } finally {
      setPending(false)
    }
  }

  function resetDefaults() {
    const defaults = rowsFrom({})
    setRows(defaults)
  }

  return (
    <section aria-labelledby="service-schedule-heading">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="service-schedule-heading" className="text-sm font-semibold">
          Schedule
        </h3>
        <p className="text-[13px] text-fg-3">Whichever comes first. A due date or mileage on a record wins.</p>
      </div>
      <ul className="divide-y divide-line-subtle rounded-lg border border-line-subtle">
        {SERVICE_RULES.map((rule) => {
          const row = rows[rule.key]
          return (
            <li
              key={rule.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
            >
              <label className="flex items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--color-accent)]"
                  checked={row.track}
                  onChange={(event) => update(rule.key, { track: event.target.checked })}
                />
                {rule.title}
              </label>
              <div
                className={`col-span-2 row-start-2 flex flex-wrap items-center gap-1.5 text-sm text-fg-3 sm:col-span-1 sm:gap-2 sm:row-start-auto ${row.track ? '' : 'opacity-40'}`}
              >
                Every
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  className="field h-8 w-20 px-2 tabular-nums sm:w-24"
                  aria-label={`${rule.title} miles`}
                  placeholder="—"
                  disabled={!row.track}
                  value={row.miles}
                  onChange={(event) => update(rule.key, { miles: event.target.value })}
                />
                mi or
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  className="field h-8 w-14 px-2 tabular-nums sm:w-16"
                  aria-label={`${rule.title} months`}
                  placeholder="—"
                  disabled={!row.track}
                  value={row.months}
                  onChange={(event) => update(rule.key, { months: event.target.value })}
                />
                <span className="sm:hidden">mo</span>
                <span className="hidden sm:inline">months</span>
              </div>
              <span className="text-right text-xs text-fg-3">
                {!row.track ? 'Not tracked' : isDefault(rule, row) ? '' : `Default ${describe(rule.miles, rule.months)}`}
              </span>
            </li>
          )
        })}
      </ul>
      {error ? <p className="mt-2 text-sm text-danger-fg">{error}</p> : null}
      {dirty ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setRows(saved)} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={() => void save()} disabled={pending}>
            Save schedule
          </button>
        </div>
      ) : JSON.stringify(saved) !== JSON.stringify(rowsFrom({})) ? (
        <div className="mt-2 text-right">
          <button type="button" className="text-[13px] text-fg-3 hover:text-fg-2" onClick={resetDefaults}>
            Reset to defaults
          </button>
        </div>
      ) : null}
    </section>
  )
}
