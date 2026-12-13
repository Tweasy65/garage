import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * The obd-tools dashboard, embedded when it's running on this computer.
 *
 * obd-tools is a local scan tool: it talks to the OBD-II adapter over Bluetooth and works
 * offline, so it can't run on Garage's servers. When it's running on the computer you're
 * browsing from, Garage shows it here, locked to this car. A cross-origin frame can't tell us
 * whether it loaded, so we ask /api/ping first and only then show the frame.
 */
const OBD_TOOLS_URL = (
  (import.meta.env.VITE_OBD_TOOLS_URL as string | undefined)?.trim() || 'http://localhost:8765'
).replace(/\/$/, '')
const POLL_MS = 10_000
const TIMEOUT_MS = 2500

type Ping = {
  app: 'obd-tools'
  version: string
  connected: boolean
  demo: boolean
  vehicle: { id: string; label: string } | null
  unknown_vin: string | null
  live: boolean
}

type Status =
  | { kind: 'checking' }
  | { kind: 'offline' }
  | { kind: 'running'; ping: Ping }

async function fetchPing(signal: AbortSignal): Promise<Ping | null> {
  try {
    const r = await fetch(`${OBD_TOOLS_URL}/api/ping`, {
      signal,
      cache: 'no-store',
      credentials: 'omit',
    })
    if (!r.ok) return null
    const body = (await r.json()) as Partial<Ping>
    return body.app === 'obd-tools' ? (body as Ping) : null
  } catch {
    return null // not running, refused, blocked by the browser, or timed out
  }
}

function connectionLabel(ping: Ping, vin: string | null) {
  if (!ping.connected) return { tone: 'outline', text: 'Running · adapter not connected' }
  const id = ping.vehicle?.id ?? ping.unknown_vin
  const here = Boolean(vin && id && id.toUpperCase() === vin.toUpperCase())
  if (here) return { tone: 'success', text: 'Connected to this car' }
  if (ping.demo) return { tone: 'info', text: 'Connected to the demo truck' }
  return {
    tone: 'warning',
    text: `Connected to ${ping.vehicle?.label ?? 'another car'}`,
  }
}

export default function LiveDiagnostics({ vin }: { vin: string | null }) {
  const [status, setStatus] = useState<Status>({ kind: 'checking' })
  const [frameKey, setFrameKey] = useState(0)
  const running = status.kind === 'running'
  const runningRef = useRef(running)
  runningRef.current = running

  const check = useCallback(async () => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    const ping = await fetchPing(ctrl.signal)
    clearTimeout(timer)
    if (ping) {
      if (!runningRef.current) setFrameKey((k) => k + 1) // (re)load the frame when it comes back
      setStatus({ kind: 'running', ping })
    } else {
      setStatus({ kind: 'offline' })
    }
  }, [])

  useEffect(() => {
    void check()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void check()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [check])

  const params = new URLSearchParams({ embed: '1', theme: 'dark' })
  if (vin) params.set('vehicle', vin)
  const embedUrl = `${OBD_TOOLS_URL}/?${params}`
  const fullUrl = vin ? `${OBD_TOOLS_URL}/?vehicle=${encodeURIComponent(vin)}` : `${OBD_TOOLS_URL}/`
  const label = running ? connectionLabel(status.ping, vin) : null

  return (
    <section className="space-y-3" aria-label="Live diagnostics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="label-caps">Live</p>
          {status.kind === 'checking' ? (
            <span className="badge badge-outline">Looking for obd-tools…</span>
          ) : null}
          {status.kind === 'offline' ? (
            <span className="badge badge-outline">obd-tools not running here</span>
          ) : null}
          {label ? (
            <span className={`badge badge-dot badge-${label.tone}`}>{label.text}</span>
          ) : null}
        </div>
        {running ? (
          <a className="btn px-3 text-xs" href={fullUrl} target="_blank" rel="noopener noreferrer">
            Open full screen
          </a>
        ) : null}
      </div>

      {running ? (
        <iframe
          key={frameKey}
          src={embedUrl}
          title="obd-tools live dashboard"
          className="block h-[min(82vh,900px)] min-h-[520px] w-full rounded-lg border border-line-subtle bg-surface"
          // Location for the drive track, sound for spoken alerts. Chrome also asks once before
          // a site can reach apps on this computer; the last two names cover that permission.
          allow="geolocation; autoplay; local-network-access; loopback-network"
          referrerPolicy="no-referrer"
        />
      ) : null}

      {status.kind === 'offline' ? (
        <div className="card card-body space-y-3">
          <p className="font-semibold">Start obd-tools on this computer to see live data here.</p>
          <p className="text-sm text-garage-muted">
            obd-tools reads the car through the OBD adapter, so it runs on the laptop that's
            paired with it, not on Garage's servers. In PowerShell, from the obd-tools folder:
          </p>
          <pre className="overflow-x-auto rounded-md border border-line-subtle bg-raised px-3 py-2 text-xs">
            {'.\\.venv\\Scripts\\activate\nobdt ui --no-browser'}
          </pre>
          <p className="text-sm text-garage-muted">
            If it's already running, your browser may be blocking this page from reaching it.
            Allow access to apps on this device when Chrome asks, then try again.
          </p>
          <button type="button" className="btn px-3 text-xs" onClick={() => void check()}>
            Try again
          </button>
        </div>
      ) : null}
    </section>
  )
}
