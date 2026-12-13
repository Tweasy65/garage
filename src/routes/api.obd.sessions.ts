import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

import { MAX_BODY_BYTES, parseSessionBatch } from '@/lib/obdSync'
import { authenticateDevice, upsertDiagnosticSessions } from '@/server/obdSync'

/**
 * obd-tools: upload drive and scan summaries (up to 50 per request). Re-sending a sourceId
 * updates it. Responds with a per-item result so the app's outbox knows what to drop.
 */
export const Route = createFileRoute('/api/obd/sessions')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateDevice(request)
        if (!auth) return json({ error: 'Invalid or revoked device token' }, { status: 401 })
        const declared = Number(request.headers.get('content-length') ?? 0)
        if (declared > MAX_BODY_BYTES) {
          return json({ error: 'Request too large' }, { status: 413 })
        }
        const text = await request.text()
        if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
          return json({ error: 'Request too large' }, { status: 413 })
        }
        let body: unknown
        try {
          body = JSON.parse(text)
        } catch {
          return json({ error: 'Body must be JSON' }, { status: 400 })
        }
        const parsed = parseSessionBatch(body)
        if (!parsed.ok) return json({ error: parsed.error }, { status: 400 })
        const results = await upsertDiagnosticSessions(auth.userId, parsed.value)
        return json({ results })
      },
    },
  },
})
