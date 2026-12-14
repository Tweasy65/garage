import type { MaintenanceRecord } from '@/lib/vehicleTypes'

export type AlertSeverity = 'overdue' | 'due-soon' | 'missing'

export type MaintenanceAlert = {
  id: string
  /** Stable per car and service: what a snooze is stored under. */
  key: string
  vehicleId: string
  vehicleLabel: string
  severity: AlertSeverity
  /** The service itself, e.g. "Oil change", without the severity wording. */
  service: string
  title: string
  /** Short, scannable delta: "1,200 mi over", "Due in 9 days". */
  detail: string
}

export type ServiceKey = 'oil' | 'tires' | 'inspection'

/** How often one service comes due on one car. `off` stops tracking it on that car. */
export type ServiceInterval = {
  miles: number | null
  months: number | null
  off?: boolean
}

export type ServiceSchedule = Partial<Record<ServiceKey, ServiceInterval>>

/** Alert key → ISO time the snooze ends. */
export type AlertSnoozes = Record<string, string>

/** What the rules need to know about a car. */
export type AlertVehicle = {
  id: string
  year: number
  make: string
  model: string
  mileage: number
  serviceSchedule?: ServiceSchedule | null
  alertSnoozes?: AlertSnoozes | null
}

export type UpcomingService = {
  key: string
  service: string
  /** "In 4 months or 2,300 mi" */
  detail: string
}

type ServiceRule = {
  key: ServiceKey
  title: string
  match: RegExp
  miles: number | null
  months: number | null
}

/** Default US-market intervals; each car can override them (`ServiceSchedule`). */
export const SERVICE_RULES: readonly ServiceRule[] = [
  { key: 'oil', title: 'Oil change', match: /oil(\s+change)?/i, miles: 5000, months: 6 },
  { key: 'tires', title: 'Tire rotation', match: /tire\s*rotat/i, miles: 7500, months: 12 },
  { key: 'inspection', title: 'Inspection', match: /inspection/i, miles: null, months: 12 },
]

/** "Due soon" is the last 500 miles or 30 days before the due point. */
const SOON_MILES = 500
const SOON_DAYS = 30
/** Only used to pick which upcoming service is nearest when one is due by miles and another by date. */
const MILES_PER_DAY = 12_000 / 365
const DAY_MS = 86_400_000
const MAX_INTERVAL_MILES = 100_000
const MAX_INTERVAL_MONTHS = 120

/** The interval in force for a service on a car, or null when the car doesn't track it. */
export function intervalFor(rule: ServiceRule, schedule?: ServiceSchedule | null) {
  const custom = schedule?.[rule.key]
  if (custom?.off) return null
  if (!custom) return { miles: rule.miles, months: rule.months }
  return { miles: custom.miles, months: custom.months }
}

export function isCustomInterval(rule: ServiceRule, schedule?: ServiceSchedule | null) {
  const custom = schedule?.[rule.key]
  if (!custom) return false
  return Boolean(custom.off) || custom.miles !== rule.miles || custom.months !== rule.months
}

/** The snooze key for a logged service type: the rule it belongs to, or its own name. */
export function serviceKeyForType(type: string): string {
  const rule = SERVICE_RULES.find((candidate) => candidate.match.test(type))
  return rule ? rule.key : `type:${type.trim().toLowerCase()}`
}

/** Drops anything malformed; only defined, non-default entries are kept. */
export function normalizeServiceSchedule(input: unknown): ServiceSchedule {
  const out: ServiceSchedule = {}
  if (!input || typeof input !== 'object') return out
  for (const rule of SERVICE_RULES) {
    const raw = (input as Record<string, unknown>)[rule.key]
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as Record<string, unknown>
    const miles = wholeInRange(entry.miles, MAX_INTERVAL_MILES)
    const months = wholeInRange(entry.months, MAX_INTERVAL_MONTHS)
    const value: ServiceInterval = entry.off ? { miles, months, off: true } : { miles, months }
    if (!value.off && miles == null && months == null) {
      throw new Error(`${rule.title}: give miles, months, or turn it off`)
    }
    if (isCustomInterval(rule, { [rule.key]: value })) out[rule.key] = value
  }
  return out
}

function wholeInRange(value: unknown, max: number): number | null {
  if (value == null || value === '') return null
  const n = Math.round(Number(value))
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(n, max)
}

type DuePoint = {
  key: string
  service: string
  dueDate: Date | null
  dueMileage: number | null
}

type ServiceState = { kind: 'missing'; key: string; service: string } | ({ kind: 'tracked' } & DuePoint)

/** Every service this car tracks, with when it next comes due. Records are newest first. */
function serviceStates(vehicle: AlertVehicle, records: MaintenanceRecord[]): ServiceState[] {
  const states: ServiceState[] = []

  for (const rule of SERVICE_RULES) {
    const interval = intervalFor(rule, vehicle.serviceSchedule)
    if (!interval) continue
    const last = records.find((record) => rule.match.test(record.type))
    if (!last) {
      states.push({ kind: 'missing', key: rule.key, service: rule.title })
      continue
    }
    const dueDate = last.nextDueDate
      ? new Date(last.nextDueDate)
      : interval.months != null
        ? addMonths(new Date(last.date), interval.months)
        : null
    const dueMileage =
      last.nextDueMileage ??
      (interval.miles != null && last.mileage != null ? last.mileage + interval.miles : null)
    if (dueDate || dueMileage != null) {
      states.push({ kind: 'tracked', key: rule.key, service: rule.title, dueDate, dueMileage })
    }
  }

  // Other services count only when their latest record says when the next one is due.
  const seen = new Set<string>()
  for (const record of records) {
    if (SERVICE_RULES.some((rule) => rule.match.test(record.type))) continue
    const key = serviceKeyForType(record.type)
    if (seen.has(key)) continue
    seen.add(key)
    if (!record.nextDueDate && record.nextDueMileage == null) continue
    states.push({
      kind: 'tracked',
      key,
      service: record.type,
      dueDate: record.nextDueDate ? new Date(record.nextDueDate) : null,
      dueMileage: record.nextDueMileage,
    })
  }

  return states
}

type Evaluation = {
  severity: 'overdue' | 'due-soon' | 'ok'
  detail: string
  /** Rough days until due, for ordering. */
  horizon: number
}

function evaluate(point: DuePoint, mileage: number, now: Date): Evaluation {
  // Whole calendar days (UTC), so "due Jun 1" is 14 days late on Jun 15 at any hour.
  const daysLeft = point.dueDate ? dayNumber(point.dueDate) - dayNumber(now) : null
  const milesLeft = point.dueMileage != null ? point.dueMileage - mileage : null
  const horizon = Math.min(
    daysLeft ?? Infinity,
    milesLeft != null ? milesLeft / MILES_PER_DAY : Infinity,
  )

  if (daysLeft != null && daysLeft < 0) {
    return { severity: 'overdue', detail: `${plural(-daysLeft, 'day')} late`, horizon }
  }
  if (milesLeft != null && milesLeft <= 0) {
    return {
      severity: 'overdue',
      detail: milesLeft === 0 ? 'Due now' : `${(-milesLeft).toLocaleString()} mi over`,
      horizon,
    }
  }
  if (daysLeft != null && daysLeft <= SOON_DAYS) {
    return { severity: 'due-soon', detail: dueIn(daysLeft), horizon }
  }
  if (milesLeft != null && milesLeft <= SOON_MILES) {
    return { severity: 'due-soon', detail: `${milesLeft.toLocaleString()} mi left`, horizon }
  }

  const parts = [
    daysLeft != null ? inTime(daysLeft) : null,
    milesLeft != null ? `${milesLeft.toLocaleString()} mi` : null,
  ].filter(Boolean)
  return { severity: 'ok', detail: `In ${parts.join(' or ')}`, horizon }
}

function dayNumber(date: Date) {
  return Math.floor(date.getTime() / DAY_MS)
}

function sortRecords(records: MaintenanceRecord[] | undefined) {
  return [...(records ?? [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

export function isSnoozed(vehicle: AlertVehicle, key: string, now: Date) {
  const until = vehicle.alertSnoozes?.[key]
  return Boolean(until && new Date(until).getTime() > now.getTime())
}

export function computeMaintenanceAlerts(
  vehicles: AlertVehicle[],
  recordsByVehicle: Record<string, MaintenanceRecord[]>,
  now = new Date(),
): MaintenanceAlert[] {
  const alerts: MaintenanceAlert[] = []

  for (const vehicle of vehicles) {
    const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`
    for (const state of serviceStates(vehicle, sortRecords(recordsByVehicle[vehicle.id]))) {
      const base = { id: `${vehicle.id}-${state.key}`, key: state.key, vehicleId: vehicle.id, vehicleLabel: label, service: state.service }
      if (state.kind === 'missing') {
        alerts.push({
          ...base,
          severity: 'missing',
          title: `No ${state.service.toLowerCase()} on record`,
          detail: 'Log one to start tracking',
        })
        continue
      }
      const result = evaluate(state, vehicle.mileage, now)
      if (result.severity === 'ok' || isSnoozed(vehicle, state.key, now)) continue
      alerts.push({
        ...base,
        severity: result.severity,
        title: `${state.service} ${result.severity === 'overdue' ? 'overdue' : 'due soon'}`,
        detail: result.detail,
      })
    }
  }

  const rank = { overdue: 0, 'due-soon': 1, missing: 2 }
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity])
}

/** The next service coming up that isn't due yet (or is snoozed), soonest first. */
export function nextServiceDue(
  vehicle: AlertVehicle,
  records: MaintenanceRecord[],
  now = new Date(),
): UpcomingService | null {
  let best: (UpcomingService & { horizon: number }) | null = null
  for (const state of serviceStates(vehicle, sortRecords(records))) {
    if (state.kind === 'missing') continue
    const result = evaluate(state, vehicle.mileage, now)
    if (result.severity !== 'ok') continue
    if (!best || result.horizon < best.horizon) {
      best = { key: state.key, service: state.service, detail: result.detail, horizon: result.horizon }
    }
  }
  return best ? { key: best.key, service: best.service, detail: best.detail } : null
}

/** Snoozes still in force on a car, for an "undo" line. */
export function activeSnoozes(
  vehicle: AlertVehicle,
  records: MaintenanceRecord[],
  now = new Date(),
): { key: string; service: string; until: string }[] {
  const names = new Map(serviceStates(vehicle, sortRecords(records)).map((state) => [state.key, state.service]))
  return Object.entries(vehicle.alertSnoozes ?? {})
    .filter(([key]) => isSnoozed(vehicle, key, now) && names.has(key))
    .map(([key, until]) => ({ key, service: names.get(key)!, until }))
}

export function isActionableAlert(alert: MaintenanceAlert): boolean {
  return alert.severity === 'overdue' || alert.severity === 'due-soon'
}

export function actionableAlerts(alerts: MaintenanceAlert[]): MaintenanceAlert[] {
  return alerts.filter(isActionableAlert)
}

export function addMonths(date: Date, months: number) {
  const out = new Date(date)
  const day = out.getUTCDate()
  out.setUTCDate(1)
  out.setUTCMonth(out.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate()
  out.setUTCDate(Math.min(day, lastDay))
  return out
}

function plural(count: number, unit: string) {
  return `${count.toLocaleString()} ${unit}${count === 1 ? '' : 's'}`
}

function dueIn(days: number) {
  if (days <= 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}

/** "3 weeks", "4 months", "2 years" */
function inTime(days: number) {
  if (days < 14) return plural(days, 'day')
  if (days < 60) return plural(Math.round(days / 7), 'week')
  if (days < 730) return plural(Math.round(days / 30.44), 'month')
  return plural(Math.round(days / 365.25), 'year')
}
