import { createServerFn } from '@tanstack/react-start'
import { and, eq } from 'drizzle-orm'

import { db } from '@/db'
import { maintenanceRecords, vehicles } from '@/db/schema'
import {
  normalizeServiceSchedule,
  serviceKeyForType,
  type AlertSnoozes,
  type ServiceSchedule,
} from '@/lib/maintenanceAlerts'
import type { MaintenanceInput } from '@/lib/vehicleTypes'
import { assertVehicleOwner, requireUserId } from '@/server/auth'
import { mapMaintenance } from '@/server/mappers'

function normalizeMaintenanceInput(data: MaintenanceInput) {
  const type = data.type.trim()
  if (!type) throw new Error('Maintenance type is required')
  const date = new Date(data.date)
  if (Number.isNaN(date.getTime())) throw new Error('Enter a valid date')

  return {
    vehicleId: data.vehicleId,
    date,
    type,
    description: data.description?.trim() || null,
    costCents: data.costCents ?? null,
    mileage: data.mileage ?? null,
    serviceProvider: data.serviceProvider?.trim() || null,
    nextDueDate: data.nextDueDate ? new Date(data.nextDueDate) : null,
    nextDueMileage: data.nextDueMileage ?? null,
  }
}

export const addMaintenanceRecord = createServerFn({ method: 'POST' })
  .inputValidator((data: MaintenanceInput) => data)
  .handler(async ({ data }) => {
    const userId = await requireUserId('Sign in to manage maintenance records')
    const values = normalizeMaintenanceInput(data)
    const vehicle = await assertVehicleOwner(values.vehicleId, userId)

    const [row] = await db
      .insert(maintenanceRecords)
      .values({ ...values, userId })
      .returning()

    const nextMileage =
      values.mileage != null && values.mileage > vehicle.mileage
        ? values.mileage
        : undefined

    await db
      .update(vehicles)
      .set({
        updatedAt: new Date(),
        ...(nextMileage != null ? { mileage: nextMileage } : {}),
        // Logging the service settles it, so a snooze on it has done its job.
        alertSnoozes: withoutSnooze(vehicle.alertSnoozes, serviceKeyForType(values.type)),
      })
      .where(eq(vehicles.id, values.vehicleId))

    return { record: mapMaintenance(row) }
  })

export const updateMaintenanceRecord = createServerFn({ method: 'POST' })
  .inputValidator((data: MaintenanceInput & { id: string }) => data)
  .handler(async ({ data }) => {
    const userId = await requireUserId('Sign in to manage maintenance records')
    const values = normalizeMaintenanceInput(data)
    const vehicle = await assertVehicleOwner(values.vehicleId, userId)

    const [row] = await db
      .update(maintenanceRecords)
      .set(values)
      .where(
        and(
          eq(maintenanceRecords.id, data.id),
          eq(maintenanceRecords.userId, userId),
        ),
      )
      .returning()

    if (!row) throw new Error('Maintenance record not found')

    const nextMileage =
      values.mileage != null && values.mileage > vehicle.mileage
        ? values.mileage
        : undefined

    await db
      .update(vehicles)
      .set({
        updatedAt: new Date(),
        ...(nextMileage != null ? { mileage: nextMileage } : {}),
        // Logging the service settles it, so a snooze on it has done its job.
        alertSnoozes: withoutSnooze(vehicle.alertSnoozes, serviceKeyForType(values.type)),
      })
      .where(eq(vehicles.id, values.vehicleId))

    return { record: mapMaintenance(row) }
  })

export const deleteMaintenanceRecord = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const userId = await requireUserId('Sign in to manage maintenance records')

    const [row] = await db
      .delete(maintenanceRecords)
      .where(
        and(
          eq(maintenanceRecords.id, data.id),
          eq(maintenanceRecords.userId, userId),
        ),
      )
      .returning({ id: maintenanceRecords.id })

    if (!row) throw new Error('Maintenance record not found')
    return { ok: true }
  })

/** Drops `key` and any snooze that has already run out. */
function withoutSnooze(snoozes: AlertSnoozes | null | undefined, key?: string): AlertSnoozes {
  const now = Date.now()
  const out: AlertSnoozes = {}
  for (const [k, until] of Object.entries(snoozes ?? {})) {
    if (k !== key && new Date(until).getTime() > now) out[k] = until
  }
  return out
}

const MAX_SNOOZE_DAYS = 365

export const updateServiceSchedule = createServerFn({ method: 'POST' })
  .inputValidator((data: { vehicleId: string; schedule: ServiceSchedule }) => ({
    vehicleId: data.vehicleId,
    schedule: normalizeServiceSchedule(data.schedule),
  }))
  .handler(async ({ data }) => {
    const userId = await requireUserId('Sign in to change service intervals')
    await assertVehicleOwner(data.vehicleId, userId)
    await db
      .update(vehicles)
      .set({ serviceSchedule: data.schedule, updatedAt: new Date() })
      .where(and(eq(vehicles.id, data.vehicleId), eq(vehicles.userId, userId)))
    return { schedule: data.schedule }
  })

/** Hide a due item for `days` days without logging anything; `days: null` brings it back. */
export const snoozeServiceAlert = createServerFn({ method: 'POST' })
  .inputValidator((data: { vehicleId: string; key: string; days: number | null }) => {
    const key = String(data.key ?? '').trim().slice(0, 200)
    if (!key) throw new Error('Missing service')
    if (data.days != null && (!Number.isFinite(data.days) || data.days < 1 || data.days > MAX_SNOOZE_DAYS)) {
      throw new Error(`Snooze for 1 to ${MAX_SNOOZE_DAYS} days`)
    }
    return { vehicleId: data.vehicleId, key, days: data.days == null ? null : Math.round(data.days) }
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId('Sign in to snooze service')
    const vehicle = await assertVehicleOwner(data.vehicleId, userId)
    const snoozes = withoutSnooze(vehicle.alertSnoozes, data.key)
    if (data.days != null) {
      snoozes[data.key] = new Date(Date.now() + data.days * 86_400_000).toISOString()
    }
    await db
      .update(vehicles)
      .set({ alertSnoozes: snoozes })
      .where(and(eq(vehicles.id, data.vehicleId), eq(vehicles.userId, userId)))
    return { snoozes }
  })
