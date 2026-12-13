/**
 * Sync contract with the obd-tools companion app (a local OBD-II scan tool on a laptop).
 *
 * obd-tools records every reading locally and works offline. When it's online it sends Garage
 * short summaries of drives and scans: distance, trouble codes, misfire counts per cylinder,
 * findings and the scan report. Never raw readings or GPS.
 *
 * Auth is a per-device token sent in the `X-Device-Token` header (not `Authorization`, which
 * Clerk's middleware reads as a session token). Pure functions only, so this file is unit-tested.
 */
import {
  DIAGNOSTIC_KINDS,
  DIAGNOSTIC_SEVERITIES,
} from '../db/schema'
import type {
  DiagnosticCodes,
  DiagnosticFinding,
  DiagnosticKind,
  DiagnosticMisfires,
} from '../db/schema'

export const DEVICE_TOKEN_HEADER = 'x-device-token'
export const DEVICE_TOKEN_PREFIX = 'gobd_'
export const MAX_BODY_BYTES = 256 * 1024
export const MAX_BATCH = 50

const TOKEN_RE = /^gobd_[A-Za-z0-9_-]{43}$/
const SOURCE_ID_RE = /^[A-Za-z0-9._:-]{1,80}$/
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DTC_RE = /^[PCBU][0-9A-F]{4}$/
const MAX_FINDINGS = 50
const MAX_CODES = 50
const MAX_TITLE = 200
const MAX_DETAIL = 4000
const MAX_REPORT = 100_000
const MAX_TRANSMISSION_JSON = 16_000

function base64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A new device token: "gobd_" + 32 random bytes, base64url (43 chars). */
export function generateDeviceToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return DEVICE_TOKEN_PREFIX + base64Url(bytes)
}

/** SHA-256 hex of a token: what's stored and looked up, never the token itself. */
export async function hashDeviceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  )
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

/** "gobd_AbC1…" for showing which token is which. */
export function tokenDisplayPrefix(token: string): string {
  return token.slice(0, DEVICE_TOKEN_PREFIX.length + 6)
}

/** The token from a request header value, or null if it isn't one of ours. */
export function readDeviceToken(value: string | null | undefined): string | null {
  const token = value?.trim()
  return token && TOKEN_RE.test(token) ? token : null
}

export type DiagnosticSessionInput = {
  sourceId: string
  vehicleId: string
  kind: DiagnosticKind
  startedAt: Date
  endedAt: Date | null
  distanceKm: number | null
  maxCoolantC: number | null
  mil: boolean | null
  codes: DiagnosticCodes
  misfires: DiagnosticMisfires
  findings: DiagnosticFinding[]
  transmission: Record<string, unknown> | null
  reportMd: string | null
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string }

class Invalid extends Error {}

function fail(path: string, message: string): never {
  throw new Invalid(`${path}: ${message}`)
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function optionalNumber(
  v: unknown,
  path: string,
  min: number,
  max: number,
): number | null {
  if (v === undefined || v === null) return null
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'must be a number')
  if (v < min || v > max) fail(path, `must be between ${min} and ${max}`)
  return v
}

function date(v: unknown, path: string, now: Date): Date {
  if (typeof v !== 'string') fail(path, 'must be an ISO date string')
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) fail(path, 'is not a valid date')
  if (d.getUTCFullYear() < 1990) fail(path, 'is too far in the past')
  if (d.getTime() > now.getTime() + 24 * 3600 * 1000) fail(path, 'is in the future')
  return d
}

function text(v: unknown, path: string, max: number): string {
  if (typeof v !== 'string') fail(path, 'must be text')
  const s = v.trim()
  if (!s) fail(path, 'is empty')
  if (s.length > max) fail(path, `is longer than ${max} characters`)
  return s
}

function codes(v: unknown, path: string): DiagnosticCodes {
  const out: DiagnosticCodes = { stored: [], pending: [], permanent: [] }
  if (v === undefined || v === null) return out
  if (!isRecord(v)) fail(path, 'must be an object')
  for (const kind of ['stored', 'pending', 'permanent'] as const) {
    const list = v[kind]
    if (list === undefined || list === null) continue
    if (!Array.isArray(list)) fail(`${path}.${kind}`, 'must be a list')
    if (list.length > MAX_CODES) fail(`${path}.${kind}`, `has more than ${MAX_CODES} codes`)
    const seen = new Set<string>()
    for (const [i, c] of list.entries()) {
      if (typeof c !== 'string' || !DTC_RE.test(c.toUpperCase())) {
        fail(`${path}.${kind}[${i}]`, 'is not a trouble code like P0304')
      }
      seen.add(c.toUpperCase())
    }
    out[kind] = [...seen]
  }
  return out
}

function misfires(v: unknown, path: string): DiagnosticMisfires {
  if (v === undefined || v === null) return {}
  if (!isRecord(v)) fail(path, 'must be an object')
  const out: DiagnosticMisfires = {}
  for (const [cyl, m] of Object.entries(v)) {
    const n = Number(cyl)
    if (!Number.isInteger(n) || n < 1 || n > 16 || String(n) !== cyl) {
      fail(`${path}.${cyl}`, 'cylinder must be 1-16')
    }
    if (!isRecord(m)) fail(`${path}.${cyl}`, 'must be an object')
    const count = optionalNumber(m.count, `${path}.${cyl}.count`, 0, 10_000_000)
    const average = optionalNumber(m.average, `${path}.${cyl}.average`, 0, 10_000_000)
    out[cyl] = {
      count: count === null ? null : Math.round(count),
      average: average === null ? null : Math.round(average),
    }
  }
  return out
}

function findings(v: unknown, path: string): DiagnosticFinding[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) fail(path, 'must be a list')
  if (v.length > MAX_FINDINGS) fail(path, `has more than ${MAX_FINDINGS} findings`)
  return v.map((f, i) => {
    const p = `${path}[${i}]`
    if (!isRecord(f)) fail(p, 'must be an object')
    const severity = f.severity
    if (
      typeof severity !== 'string' ||
      !(DIAGNOSTIC_SEVERITIES as readonly string[]).includes(severity)
    ) {
      fail(`${p}.severity`, `must be one of ${DIAGNOSTIC_SEVERITIES.join(', ')}`)
    }
    return {
      severity: severity as DiagnosticFinding['severity'],
      title: text(f.title, `${p}.title`, MAX_TITLE),
      detail:
        f.detail === undefined || f.detail === null || f.detail === ''
          ? ''
          : text(f.detail, `${p}.detail`, MAX_DETAIL),
    }
  })
}

function session(v: unknown, path: string, now: Date): DiagnosticSessionInput {
  if (!isRecord(v)) fail(path, 'must be an object')
  if (typeof v.sourceId !== 'string' || !SOURCE_ID_RE.test(v.sourceId)) {
    fail(`${path}.sourceId`, 'must be 1-80 letters, digits or . _ : -')
  }
  if (typeof v.vehicleId !== 'string' || !UUID_RE.test(v.vehicleId)) {
    fail(`${path}.vehicleId`, 'must be a Garage vehicle id')
  }
  if (
    typeof v.kind !== 'string' ||
    !(DIAGNOSTIC_KINDS as readonly string[]).includes(v.kind)
  ) {
    fail(`${path}.kind`, `must be one of ${DIAGNOSTIC_KINDS.join(', ')}`)
  }
  const startedAt = date(v.startedAt, `${path}.startedAt`, now)
  const endedAt =
    v.endedAt === undefined || v.endedAt === null
      ? null
      : date(v.endedAt, `${path}.endedAt`, now)
  if (endedAt && endedAt < startedAt) fail(`${path}.endedAt`, 'is before startedAt')
  if (v.mil !== undefined && v.mil !== null && typeof v.mil !== 'boolean') {
    fail(`${path}.mil`, 'must be true or false')
  }
  let transmission: Record<string, unknown> | null = null
  if (v.transmission !== undefined && v.transmission !== null) {
    if (!isRecord(v.transmission)) fail(`${path}.transmission`, 'must be an object')
    if (JSON.stringify(v.transmission).length > MAX_TRANSMISSION_JSON) {
      fail(`${path}.transmission`, 'is too large')
    }
    transmission = v.transmission
  }
  const reportMd =
    v.reportMd === undefined || v.reportMd === null || v.reportMd === ''
      ? null
      : text(v.reportMd, `${path}.reportMd`, MAX_REPORT)
  return {
    sourceId: v.sourceId,
    vehicleId: v.vehicleId.toLowerCase(),
    kind: v.kind as DiagnosticKind,
    startedAt,
    endedAt,
    distanceKm: optionalNumber(v.distanceKm, `${path}.distanceKm`, 0, 5000),
    maxCoolantC: optionalNumber(v.maxCoolantC, `${path}.maxCoolantC`, -60, 200),
    mil: (v.mil as boolean | undefined) ?? null,
    codes: codes(v.codes, `${path}.codes`),
    misfires: misfires(v.misfires, `${path}.misfires`),
    findings: findings(v.findings, `${path}.findings`),
    transmission,
    reportMd,
  }
}

/** Validate a POST /api/obd/sessions body: `{ sessions: [...] }`, 1-50 items, unique sourceIds. */
export function parseSessionBatch(
  body: unknown,
  now: Date = new Date(),
): ValidationResult<DiagnosticSessionInput[]> {
  try {
    if (!isRecord(body) || !Array.isArray(body.sessions)) {
      fail('body', 'must be { "sessions": [...] }')
    }
    const list = body.sessions
    if (list.length === 0) fail('sessions', 'is empty')
    if (list.length > MAX_BATCH) fail('sessions', `has more than ${MAX_BATCH} items`)
    const out = list.map((s, i) => session(s, `sessions[${i}]`, now))
    const ids = new Set(out.map((s) => s.sourceId))
    if (ids.size !== out.length) fail('sessions', 'has duplicate sourceIds')
    return { ok: true, value: out }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message }
    throw e
  }
}
