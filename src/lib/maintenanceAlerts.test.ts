import { describe, expect, it } from 'vitest'

import {
  activeSnoozes,
  addMonths,
  computeMaintenanceAlerts,
  nextServiceDue,
  normalizeServiceSchedule,
  serviceKeyForType,
  type AlertVehicle,
} from '@/lib/maintenanceAlerts'
import type { MaintenanceRecord } from '@/lib/vehicleTypes'

const NOW = new Date('2026-06-15T12:00:00Z')

function car(overrides: Partial<AlertVehicle> = {}): AlertVehicle {
  return { id: 'car', year: 1967, make: 'Ford', model: 'Mustang', mileage: 50_000, ...overrides }
}

let nextId = 0
function rec(type: string, date: string, mileage: number | null, extra: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  nextId += 1
  return {
    id: `r${nextId}`,
    vehicleId: 'car',
    date: new Date(date).toISOString(),
    type,
    description: null,
    costCents: null,
    mileage,
    serviceProvider: null,
    nextDueDate: null,
    nextDueMileage: null,
    ...extra,
  }
}

/** Oil, tires and inspection all logged recently, so nothing is due unless a test says so. */
function freshHistory(): MaintenanceRecord[] {
  return [
    rec('Oil change', '2026-05-01', 49_500),
    rec('Tire rotation', '2026-05-01', 49_500),
    rec('Inspection', '2026-05-01', 49_500),
  ]
}

function alertsFor(vehicle: AlertVehicle, records: MaintenanceRecord[], now = NOW) {
  return computeMaintenanceAlerts([vehicle], { [vehicle.id]: records }, now)
}

function only(vehicle: AlertVehicle, records: MaintenanceRecord[], key: string) {
  return alertsFor(vehicle, records).filter((alert) => alert.key === key)
}

describe('default intervals', () => {
  it('flags nothing when every service is recent', () => {
    expect(alertsFor(car(), freshHistory())).toEqual([])
  })

  it('reports services never logged as missing, not overdue', () => {
    const alerts = alertsFor(car(), [])
    expect(alerts.map((alert) => [alert.key, alert.severity])).toEqual([
      ['oil', 'missing'],
      ['tires', 'missing'],
      ['inspection', 'missing'],
    ])
  })

  it('makes oil overdue by miles', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', 44_000)]
    const [alert] = only(car(), records, 'oil')
    expect(alert).toMatchObject({ severity: 'overdue', detail: '1,000 mi over', service: 'Oil change' })
  })

  it('makes oil overdue by time (6 months)', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2025-12-01', 49_900)]
    const [alert] = only(car(), records, 'oil')
    expect(alert.severity).toBe('overdue')
    expect(alert.detail).toBe('14 days late')
  })

  it('says "Due now" at exactly the interval', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', 45_000)]
    expect(only(car(), records, 'oil')[0].detail).toBe('Due now')
  })

  it('warns in the last 500 miles', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', 45_300)]
    expect(only(car(), records, 'oil')[0]).toMatchObject({ severity: 'due-soon', detail: '300 mi left' })
  })

  it('warns in the last 30 days', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-01-01', 49_900)]
    expect(only(car(), records, 'oil')[0]).toMatchObject({ severity: 'due-soon', detail: 'Due in 16 days' })
  })

  it('uses the latest record of a service, whatever order they arrive in', () => {
    const records = [rec('Oil change', '2026-05-01', 49_500), ...freshHistory().slice(1), rec('Oil change', '2024-01-01', 30_000)]
    expect(only(car(), records, 'oil')).toEqual([])
  })

  it('skips the miles rule when the record has no odometer reading', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', null)]
    expect(only(car({ mileage: 99_000 }), records, 'oil')).toEqual([])
  })
})

describe('per-car schedule', () => {
  it('uses a longer oil interval for a classic', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2025-10-01', 49_000)]
    const classic = car({ serviceSchedule: { oil: { miles: 3000, months: 12 } } })
    expect(only(car(), records, 'oil')).toHaveLength(1)
    expect(only(classic, records, 'oil')).toEqual([])
  })

  it('stops tracking a service that is turned off, including "never logged"', () => {
    const vehicle = car({ serviceSchedule: { inspection: { miles: null, months: 12, off: true } } })
    expect(alertsFor(vehicle, []).map((alert) => alert.key)).toEqual(['oil', 'tires'])
  })

  it('can track by miles only', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2020-01-01', 49_000)]
    const vehicle = car({ serviceSchedule: { oil: { miles: 3000, months: null } } })
    expect(only(vehicle, records, 'oil')).toEqual([])
  })
})

describe('explicit next-due on a record', () => {
  it('wins over the interval for that service', () => {
    const records = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', 49_500, { nextDueMileage: 50_300 })]
    expect(only(car(), records, 'oil')[0]).toMatchObject({ severity: 'due-soon', detail: '300 mi left' })
  })

  it('gives one alert per service, not one per field', () => {
    const records = [
      ...freshHistory().slice(1),
      rec('Oil change', '2025-01-01', 40_000, { nextDueMileage: 45_000, nextDueDate: '2025-07-01' }),
    ]
    expect(only(car(), records, 'oil')).toHaveLength(1)
  })

  it('tracks other services only from their latest record', () => {
    const records = [
      ...freshHistory(),
      rec('Coolant flush', '2026-06-01', 49_900, { nextDueDate: '2028-06-01' }),
      rec('Coolant flush', '2023-01-01', 30_000, { nextDueDate: '2024-01-01' }),
    ]
    expect(alertsFor(car(), records)).toEqual([])
  })

  it('flags an overdue custom service by its own name', () => {
    const records = [...freshHistory(), rec('Coolant flush', '2023-01-01', 30_000, { nextDueDate: '2026-06-01' })]
    expect(alertsFor(car(), records)).toEqual([
      expect.objectContaining({ key: 'type:coolant flush', service: 'Coolant flush', severity: 'overdue', detail: '14 days late' }),
    ])
  })
})

describe('snoozes', () => {
  const overdue = [...freshHistory().slice(1), rec('Oil change', '2026-05-01', 44_000)]

  it('hides a snoozed alert until the snooze ends', () => {
    const vehicle = car({ alertSnoozes: { oil: '2026-07-01T00:00:00Z' } })
    expect(only(vehicle, overdue, 'oil')).toEqual([])
    expect(alertsFor(vehicle, overdue, new Date('2026-07-02T00:00:00Z')).map((a) => a.key)).toContain('oil')
  })

  it('lists active snoozes for an undo line', () => {
    const vehicle = car({ alertSnoozes: { oil: '2026-07-01T00:00:00Z', tires: '2026-01-01T00:00:00Z' } })
    expect(activeSnoozes(vehicle, overdue, NOW)).toEqual([
      { key: 'oil', service: 'Oil change', until: '2026-07-01T00:00:00Z' },
    ])
  })

  it('keys a logged type to the snooze it settles', () => {
    expect(serviceKeyForType('Oil change')).toBe('oil')
    expect(serviceKeyForType('Synthetic oil')).toBe('oil')
    expect(serviceKeyForType('Tire Rotation')).toBe('tires')
    expect(serviceKeyForType(' Coolant Flush ')).toBe('type:coolant flush')
  })
})

describe('nextServiceDue', () => {
  it('names the nearest service that is not due yet', () => {
    const records = [
      rec('Oil change', '2026-05-01', 49_500), // due Nov 1 or 54,500
      rec('Tire rotation', '2026-03-01', 46_000), // due Mar 1 2027 or 53,500
      rec('Inspection', '2026-05-01', null), // due May 1 2027
    ]
    expect(nextServiceDue(car(), records, NOW)).toEqual({
      key: 'tires',
      service: 'Tire rotation',
      detail: 'In 9 months or 3,500 mi',
    })
  })

  it('reads months and miles in plain words', () => {
    const records = [rec('Oil change', '2026-05-01', 49_500)]
    const vehicle = car({ serviceSchedule: { tires: { miles: null, months: 12, off: true }, inspection: { miles: null, months: 12, off: true } } })
    expect(nextServiceDue(vehicle, records, NOW)?.detail).toBe('In 5 months or 4,500 mi')
  })

  it('returns null when nothing is tracked yet', () => {
    expect(nextServiceDue(car(), [], NOW)).toBeNull()
  })

  it('leaves out services that are already due', () => {
    const records = [rec('Oil change', '2026-05-01', 44_000), rec('Inspection', '2026-05-01', null)]
    const vehicle = car({ serviceSchedule: { tires: { miles: null, months: 12, off: true } } })
    expect(nextServiceDue(vehicle, records, NOW)?.key).toBe('inspection')
  })
})

describe('normalizeServiceSchedule', () => {
  it('keeps only entries that differ from the defaults', () => {
    expect(
      normalizeServiceSchedule({
        oil: { miles: 5000, months: 6 },
        tires: { miles: '10000', months: 12 },
        inspection: { miles: null, months: 12, off: true },
        bogus: { miles: 1 },
      }),
    ).toEqual({ tires: { miles: 10_000, months: 12 }, inspection: { miles: null, months: 12, off: true } })
  })

  it('refuses a tracked service with no interval', () => {
    expect(() => normalizeServiceSchedule({ oil: { miles: null, months: null } })).toThrow(/Oil change/)
  })

  it('ignores junk', () => {
    expect(normalizeServiceSchedule(null)).toEqual({})
    expect(normalizeServiceSchedule({ oil: { miles: -5, months: 'x', off: true } })).toEqual({
      oil: { miles: null, months: null, off: true },
    })
  })
})

describe('addMonths', () => {
  it('clamps to the end of shorter months', () => {
    expect(addMonths(new Date('2026-08-31T00:00:00Z'), 6).toISOString()).toBe('2027-02-28T00:00:00.000Z')
  })
})
