import { useRouter } from '@tanstack/react-router'
import { MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useGarageAlerts } from '@/components/garage/garageAlertsContext'
import { SERVICE_RULES, type MaintenanceAlert, type ServiceSchedule } from '@/lib/maintenanceAlerts'
import { snoozeServiceAlert, updateServiceSchedule } from '@/server/maintenance'

const SNOOZES = [
  { days: 14, label: 'Snooze 2 weeks' },
  { days: 30, label: 'Snooze 1 month' },
  { days: 90, label: 'Snooze 3 months' },
]

/**
 * The "⋯" on a due row: put it off without logging fake service, or stop tracking that
 * service on this car (an inspection the state doesn't require, a car on storage oil).
 */
export default function ServiceRowMenu({
  alert,
  schedule,
}: {
  alert: MaintenanceAlert
  /** The car's current schedule; needed to offer "Stop tracking". */
  schedule?: ServiceSchedule
}) {
  const router = useRouter()
  const { refreshAlerts } = useGarageAlerts()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const rule = SERVICE_RULES.find((candidate) => candidate.key === alert.key)
  const canSnooze = alert.severity !== 'missing'
  const canStop = Boolean(rule && schedule)

  useEffect(() => {
    if (!open) return
    function onDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!canSnooze && !canStop) return null

  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(null)
    try {
      await action()
      setOpen(false)
      await router.invalidate()
      await refreshAlerts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setPending(false)
    }
  }

  function snooze(days: number) {
    void run(() => snoozeServiceAlert({ data: { vehicleId: alert.vehicleId, key: alert.key, days } }))
  }

  function stopTracking() {
    if (!rule || !schedule) return
    const current = schedule[rule.key]
    const next: ServiceSchedule = {
      ...schedule,
      [rule.key]: { miles: current?.miles ?? rule.miles, months: current?.months ?? rule.months, off: true },
    }
    void run(() => updateServiceSchedule({ data: { vehicleId: alert.vehicleId, schedule: next } }))
  }

  return (
    <div ref={ref} className="relative z-20 -my-1">
      <button
        type="button"
        className="icon-btn size-8"
        aria-label={`More for ${alert.service}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-lg border border-line bg-overlay py-1 shadow-xl"
        >
          {canSnooze
            ? SNOOZES.map((option) => (
                <button
                  key={option.days}
                  type="button"
                  role="menuitem"
                  disabled={pending}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-raised disabled:opacity-50"
                  onClick={() => snooze(option.days)}
                >
                  {option.label}
                </button>
              ))
            : null}
          {canStop ? (
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              className={`block w-full px-3 py-2 text-left text-sm text-fg-2 hover:bg-raised disabled:opacity-50 ${canSnooze ? 'border-t border-line-subtle' : ''}`}
              onClick={stopTracking}
            >
              Stop tracking on this car
            </button>
          ) : null}
          {error ? <p className="px-3 py-2 text-xs text-danger-fg">{error}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
