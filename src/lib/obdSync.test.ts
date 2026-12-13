import { describe, expect, it } from 'vitest'

import {
  generateDeviceToken,
  hashDeviceToken,
  MAX_BATCH,
  parseSessionBatch,
  readDeviceToken,
  tokenDisplayPrefix,
} from './obdSync'

const NOW = new Date('2026-12-13T18:00:00Z')
const VEHICLE = '3f1c2a8e-5b7d-4c11-9a0e-2d6f8b9c0e14'

function drive(overrides: Record<string, unknown> = {}) {
  return {
    sourceId: 'inst-a1:session:42',
    vehicleId: VEHICLE,
    kind: 'drive',
    startedAt: '2026-12-13T16:00:00Z',
    endedAt: '2026-12-13T16:40:00Z',
    distanceKm: 31.4,
    maxCoolantC: 98,
    mil: true,
    codes: { stored: ['P0304', 'p0300'], pending: ['P0357'] },
    misfires: { '4': { count: 4517, average: 847 }, '5': { count: 28, average: 1601 } },
    findings: [
      { severity: 'high', title: 'Cylinder 4 misfiring', detail: 'Swap coil 4 with 3.' },
    ],
    transmission: { verdict: 'ok' },
    ...overrides,
  }
}

function parse(sessions: unknown[]) {
  return parseSessionBatch({ sessions }, NOW)
}

function errorOf(sessions: unknown[]) {
  const r = parse(sessions)
  if (r.ok) throw new Error('expected a validation error')
  return r.error
}

describe('device tokens', () => {
  it('generates distinct tokens in the expected format', () => {
    const a = generateDeviceToken()
    const b = generateDeviceToken()
    expect(a).not.toBe(b)
    expect(readDeviceToken(a)).toBe(a)
    expect(a).toMatch(/^gobd_[A-Za-z0-9_-]{43}$/)
  })

  it('hashes to stable SHA-256 hex', async () => {
    expect(await hashDeviceToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    const t = generateDeviceToken()
    expect(await hashDeviceToken(t)).toBe(await hashDeviceToken(t))
  })

  it('rejects headers that are not device tokens', () => {
    expect(readDeviceToken(null)).toBeNull()
    expect(readDeviceToken('')).toBeNull()
    expect(readDeviceToken('Bearer gobd_x')).toBeNull()
    expect(readDeviceToken('gobd_short')).toBeNull()
    const t = generateDeviceToken()
    expect(readDeviceToken(`  ${t}  `)).toBe(t)
  })

  it('shows only a short prefix', () => {
    const t = generateDeviceToken()
    expect(tokenDisplayPrefix(t)).toHaveLength(11)
    expect(t.startsWith(tokenDisplayPrefix(t))).toBe(true)
  })
})

describe('parseSessionBatch', () => {
  it('accepts a full drive summary and normalizes it', () => {
    const r = parse([drive()])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const s = r.value[0]
    expect(s.startedAt.toISOString()).toBe('2026-12-13T16:00:00.000Z')
    expect(s.codes).toEqual({ stored: ['P0304', 'P0300'], pending: ['P0357'], permanent: [] })
    expect(s.misfires['4']).toEqual({ count: 4517, average: 847 })
    expect(s.findings[0].severity).toBe('high')
    expect(s.reportMd).toBeNull()
  })

  it('accepts a minimal scan', () => {
    const r = parse([
      { sourceId: 's1', vehicleId: VEHICLE, kind: 'scan', startedAt: '2026-12-01T10:00:00Z' },
    ])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value[0]).toMatchObject({
      endedAt: null,
      distanceKm: null,
      mil: null,
      misfires: {},
      findings: [],
      transmission: null,
    })
  })

  it('rejects a malformed body', () => {
    expect(parseSessionBatch(null).ok).toBe(false)
    expect(parseSessionBatch({ sessions: 'x' }).ok).toBe(false)
    expect(errorOf([])).toMatch(/empty/)
  })

  it('caps the batch size and requires unique sourceIds', () => {
    const many = Array.from({ length: MAX_BATCH + 1 }, (_, i) => drive({ sourceId: `s${i}` }))
    expect(errorOf(many)).toMatch(/more than 50/)
    expect(errorOf([drive(), drive()])).toMatch(/duplicate/)
  })

  it.each([
    [{ sourceId: 'has space' }, /sourceId/],
    [{ vehicleId: 'not-a-uuid' }, /vehicleId/],
    [{ kind: 'trip' }, /kind/],
    [{ startedAt: 'yesterday' }, /startedAt/],
    [{ startedAt: '2027-02-01T00:00:00Z' }, /future/],
    [{ endedAt: '2026-12-13T15:00:00Z' }, /before startedAt/],
    [{ distanceKm: -1 }, /distanceKm/],
    [{ distanceKm: Number.NaN }, /distanceKm/],
    [{ mil: 'yes' }, /mil/],
    [{ codes: { stored: ['P30'] } }, /trouble code/],
    [{ codes: { stored: 'P0300' } }, /list/],
    [{ misfires: { '0': { count: 1 } } }, /cylinder/],
    [{ misfires: { '17': { count: 1 } } }, /cylinder/],
    [{ findings: [{ severity: 'critical', title: 'x' }] }, /severity/],
    [{ findings: [{ severity: 'low', title: '' }] }, /title/],
    [{ transmission: 'ok' }, /transmission/],
    [{ transmission: { blob: 'x'.repeat(20_000) } }, /too large/],
    [{ reportMd: 'x'.repeat(100_001) }, /reportMd/],
  ])('rejects %o', (override, message) => {
    expect(errorOf([drive(override)])).toMatch(message)
  })

  it('names the failing item in the error', () => {
    expect(errorOf([drive({ sourceId: 'a' }), drive({ sourceId: 'b', kind: 'x' })])).toMatch(
      /^sessions\[1\]\.kind/,
    )
  })
})
