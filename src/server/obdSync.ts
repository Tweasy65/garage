import { and, eq, inArray, isNull, sql } from 'drizzle-orm'

import { db } from '@/db'
import { deviceTokens, diagnosticSessions, vehicles } from '@/db/schema'
import {
  DEVICE_TOKEN_HEADER,
  hashDeviceToken,
  readDeviceToken,
} from '@/lib/obdSync'
import type { DiagnosticSessionInput } from '@/lib/obdSync'

export type DeviceAuth = { userId: string; tokenId: string }

/** The owner of the device token on a request, or null (missing, malformed, unknown or revoked). */
export async function authenticateDevice(
  request: Request,
): Promise<DeviceAuth | null> {
  const token = readDeviceToken(request.headers.get(DEVICE_TOKEN_HEADER))
  if (!token) return null
  const hash = await hashDeviceToken(token)
  const [row] = await db
    .select({ id: deviceTokens.id, userId: deviceTokens.userId })
    .from(deviceTokens)
    .where(and(eq(deviceTokens.tokenHash, hash), isNull(deviceTokens.revokedAt)))
    .limit(1)
  if (!row) return null
  await db
    .update(deviceTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(deviceTokens.id, row.id))
  return { userId: row.userId, tokenId: row.id }
}

export type ObdVehicle = {
  id: string
  year: number
  make: string
  model: string
  trim: string | null
  vin: string | null
  engineType: string | null
  engineSize: string | null
  transmission: string | null
  mileage: number
}

/** What obd-tools needs to link its cars to Garage vehicles (by VIN, or picked by hand). */
export async function listVehiclesForDevice(userId: string): Promise<ObdVehicle[]> {
  return db
    .select({
      id: vehicles.id,
      year: vehicles.year,
      make: vehicles.make,
      model: vehicles.model,
      trim: vehicles.trim,
      vin: vehicles.vin,
      engineType: vehicles.engineType,
      engineSize: vehicles.engineSize,
      transmission: vehicles.transmission,
      mileage: vehicles.mileage,
    })
    .from(vehicles)
    .where(eq(vehicles.userId, userId))
    .orderBy(vehicles.year, vehicles.make, vehicles.model)
}

export type SessionResult = {
  sourceId: string
  status: 'stored' | 'rejected'
  id?: string
  error?: string
}

/**
 * Store a batch of summaries. Re-sending the same sourceId updates the row, so obd-tools can
 * retry safely. Items for vehicles the user doesn't own are rejected one by one; the rest are kept.
 */
export async function upsertDiagnosticSessions(
  userId: string,
  sessions: DiagnosticSessionInput[],
): Promise<SessionResult[]> {
  const ids = [...new Set(sessions.map((s) => s.vehicleId))]
  const owned = new Set(
    (
      await db
        .select({ id: vehicles.id })
        .from(vehicles)
        .where(and(eq(vehicles.userId, userId), inArray(vehicles.id, ids)))
    ).map((r) => r.id),
  )
  const results = new Map<string, SessionResult>()
  const accepted = sessions.filter((s) => {
    if (owned.has(s.vehicleId)) return true
    results.set(s.sourceId, {
      sourceId: s.sourceId,
      status: 'rejected',
      error: 'Unknown vehicle',
    })
    return false
  })
  if (accepted.length) {
    const now = new Date()
    const stored = await db
      .insert(diagnosticSessions)
      .values(accepted.map((s) => ({ ...s, userId, updatedAt: now })))
      .onConflictDoUpdate({
        target: [diagnosticSessions.userId, diagnosticSessions.sourceId],
        set: {
          vehicleId: sql`excluded.vehicle_id`,
          kind: sql`excluded.kind`,
          startedAt: sql`excluded.started_at`,
          endedAt: sql`excluded.ended_at`,
          distanceKm: sql`excluded.distance_km`,
          maxCoolantC: sql`excluded.max_coolant_c`,
          mil: sql`excluded.mil`,
          codes: sql`excluded.codes`,
          misfires: sql`excluded.misfires`,
          findings: sql`excluded.findings`,
          transmission: sql`excluded.transmission`,
          reportMd: sql`excluded.report_md`,
          updatedAt: now,
        },
      })
      .returning({ id: diagnosticSessions.id, sourceId: diagnosticSessions.sourceId })
    for (const r of stored) {
      results.set(r.sourceId, { sourceId: r.sourceId, status: 'stored', id: r.id })
    }
  }
  return sessions.map(
    (s) =>
      results.get(s.sourceId) ?? {
        sourceId: s.sourceId,
        status: 'rejected',
        error: 'Not stored',
      },
  )
}
