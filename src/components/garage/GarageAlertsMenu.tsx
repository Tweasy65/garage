import { Bell } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'

import MaintenanceAlertRows from '@/components/garage/MaintenanceAlertRows'
import { useGarageAlerts } from '@/components/garage/garageAlertsContext'

function formatBadgeCount(count: number) {
  if (count > 9) return '9+'
  return String(count)
}

export default function GarageAlertsMenu() {
  const panelId = useId()
  const { openAlerts, openCount } = useGarageAlerts()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="garage-alerts-menu relative">
      <button
        type="button"
        className="icon-btn"
        aria-label={
          openCount > 0
            ? `${openCount} maintenance alerts`
            : 'Maintenance alerts'
        }
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell />
        {openCount > 0 ? (
          <span className="count-badge">
            {formatBadgeCount(openCount)}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Maintenance alerts"
          className="garage-alerts-menu-panel absolute right-0 top-full z-40 mt-2 w-[min(100vw-2rem,24rem)]"
        >
          <div className="card-overlay p-3">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <p className="t-title">Needs attention</p>
              {openCount > 0 ? (
                <span className="text-xs tabular-nums text-garage-muted">
                  {openCount}
                </span>
              ) : null}
            </div>
            <div className="garage-alerts-menu-scroll mt-3">
              <MaintenanceAlertRows
                alerts={openAlerts}
                linkToVehicleService
                onNavigate={() => setOpen(false)}
                emptyMessage="Nothing due — service looks current."
              />
            </div>
            <div className="mt-3 border-t border-line pt-2">
              <Link
                to="/service"
                className="btn-ghost btn-sm w-full"
                onClick={() => setOpen(false)}
              >
                All service
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
