import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, isNull } from 'drizzle-orm'

import { db } from '@/db'
import { deviceTokens } from '@/db/schema'
import {
  generateDeviceToken,
  hashDeviceToken,
  tokenDisplayPrefix,
} from '@/lib/obdSync'
import { requireUserId } from '@/server/auth'

export type DeviceTokenSummary = {
  id: string
  name: string
  tokenPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

const MAX_ACTIVE_TOKENS = 10

/** Signed-in user's active device tokens (never the tokens themselves). */
export const listDeviceTokens = createServerFn({ method: 'GET' }).handler(
  async (): Promise<DeviceTokenSummary[]> => {
    const userId = await requireUserId()
    const rows = await db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), isNull(deviceTokens.revokedAt)))
      .orderBy(desc(deviceTokens.createdAt))
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      tokenPrefix: r.tokenPrefix,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    }))
  },
)

/** Create a token for a companion app. The plain token is returned once and never stored. */
export const createDeviceToken = createServerFn({ method: 'POST' })
  .inputValidator((data: { name: string }) => {
    const name = typeof data?.name === 'string' ? data.name.trim() : ''
    if (!name) throw new Error('Give the device a name, like "Truck laptop"')
    if (name.length > 60) throw new Error('Keep the name under 60 characters')
    return { name }
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    const active = await db
      .select({ id: deviceTokens.id })
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), isNull(deviceTokens.revokedAt)))
    if (active.length >= MAX_ACTIVE_TOKENS) {
      throw new Error(`Revoke an old device first (limit ${MAX_ACTIVE_TOKENS})`)
    }
    const token = generateDeviceToken()
    const [row] = await db
      .insert(deviceTokens)
      .values({
        userId,
        name: data.name,
        tokenHash: await hashDeviceToken(token),
        tokenPrefix: tokenDisplayPrefix(token),
      })
      .returning({ id: deviceTokens.id })
    return { id: row.id, token }
  })

export const revokeDeviceToken = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    await db
      .update(deviceTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(deviceTokens.id, data.id), eq(deviceTokens.userId, userId)))
    return { ok: true }
  })
