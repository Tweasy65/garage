import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

import { authenticateDevice, listVehiclesForDevice } from '@/server/obdSync'

/** obd-tools: the device owner's vehicles, to link its cars to (by VIN, or picked once). */
export const Route = createFileRoute('/api/obd/vehicles')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateDevice(request)
        if (!auth) return json({ error: 'Invalid or revoked device token' }, { status: 401 })
        return json({ vehicles: await listVehiclesForDevice(auth.userId) })
      },
    },
  },
})
