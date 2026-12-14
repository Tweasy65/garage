import { relations } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import type { AlertSnoozes, ServiceSchedule } from '@/lib/maintenanceAlerts'

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Clerk user id — owner of this vehicle record */
    userId: text('user_id').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    trim: text('trim'),
    year: integer('year').notNull(),
    color: text('color'),
    vin: text('vin'),
    licensePlate: text('license_plate'),
    mileage: integer('mileage').notNull().default(0),
    purchaseDate: timestamp('purchase_date', { withTimezone: true }),
    notes: text('notes'),
    isProject: boolean('is_project').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    bodyStyle: text('body_style'),
    transmission: text('transmission'),
    fuelType: text('fuel_type'),
    drivetrain: text('drivetrain'),
    engineType: text('engine_type'),
    engineSize: text('engine_size'),
    seatingCapacity: integer('seating_capacity'),
    mpgCity: integer('mpg_city'),
    mpgHighway: integer('mpg_highway'),
    titleStatus: text('title_status'),
    imageUrl: text('image_url'),
    assets: jsonb('assets')
      .$type<
        Array<{
          id: string
          kind: 'image' | 'model'
          name: string
          mime: string
          src: string
          createdAt: string
        }>
      >()
      .notNull()
      .default([]),
    modelAssetId: text('model_asset_id'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    /** Per-car service intervals that differ from the defaults (see maintenanceAlerts.ts). */
    serviceSchedule: jsonb('service_schedule').$type<ServiceSchedule>().notNull().default({}),
    /** Alert key → ISO time a snoozed due item comes back. */
    alertSnoozes: jsonb('alert_snoozes').$type<AlertSnoozes>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('vehicles_user_idx').on(t.userId),
    index('vehicles_user_favorite_idx').on(t.userId, t.isFavorite),
  ],
)

export const maintenanceRecords = pgTable(
  'maintenance_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    date: timestamp('date', { withTimezone: true }).notNull(),
    type: text('type').notNull(),
    description: text('description'),
    costCents: integer('cost_cents'),
    mileage: integer('mileage'),
    serviceProvider: text('service_provider'),
    nextDueDate: timestamp('next_due_date', { withTimezone: true }),
    nextDueMileage: integer('next_due_mileage'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('maintenance_vehicle_idx').on(t.vehicleId),
    index('maintenance_user_idx').on(t.userId),
  ],
)

export const PROJECT_AREAS = [
  'engine',
  'body',
  'interior',
  'electrical',
  'misc',
] as const

export type ProjectArea = (typeof PROJECT_AREAS)[number]

export const projectItems = pgTable(
  'project_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    title: text('title').notNull(),
    notes: text('notes'),
    instructionsMd: text('instructions_md'),
    area: text('area').$type<ProjectArea>().notNull().default('misc'),
    done: boolean('done').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('project_items_vehicle_idx').on(t.vehicleId),
    index('project_items_user_idx').on(t.userId),
    index('project_items_vehicle_area_idx').on(t.vehicleId, t.area, t.sortOrder),
  ],
)

export const DIAGNOSTIC_KINDS = ['drive', 'scan', 'exhaust_check'] as const

export type DiagnosticKind = (typeof DIAGNOSTIC_KINDS)[number]

export const DIAGNOSTIC_SEVERITIES = [
  'high',
  'medium',
  'low',
  'info',
  'good',
] as const

export type DiagnosticSeverity = (typeof DIAGNOSTIC_SEVERITIES)[number]

export type DiagnosticCodes = {
  stored: string[]
  pending: string[]
  permanent: string[]
}

export type DiagnosticFinding = {
  severity: DiagnosticSeverity
  title: string
  detail: string
}

/** Per cylinder ("1".."16"): misfires this drive cycle and the PCM's 10-drive average. */
export type DiagnosticMisfires = Record<
  string,
  { count: number | null; average: number | null }
>

/**
 * Summaries of drives and scans recorded by the obd-tools companion app on a laptop.
 * Raw readings and GPS stay on the laptop; only these summaries are synced.
 */
export const diagnosticSessions = pgTable(
  'diagnostic_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    /** obd-tools' own id for this drive or scan, so re-sending it updates instead of duplicating */
    sourceId: text('source_id').notNull(),
    kind: text('kind').$type<DiagnosticKind>().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    distanceKm: real('distance_km'),
    maxCoolantC: real('max_coolant_c'),
    mil: boolean('mil'),
    codes: jsonb('codes')
      .$type<DiagnosticCodes>()
      .notNull()
      .default({ stored: [], pending: [], permanent: [] }),
    misfires: jsonb('misfires').$type<DiagnosticMisfires>().notNull().default({}),
    findings: jsonb('findings').$type<DiagnosticFinding[]>().notNull().default([]),
    transmission: jsonb('transmission').$type<Record<string, unknown>>(),
    reportMd: text('report_md'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('diagnostic_sessions_user_source_idx').on(t.userId, t.sourceId),
    index('diagnostic_sessions_vehicle_started_idx').on(t.vehicleId, t.startedAt),
  ],
)

/**
 * Tokens that let a companion app (obd-tools) sync without a browser sign-in.
 * Only a SHA-256 hash is stored; the token itself is shown once when it's created.
 */
export const deviceTokens = pgTable(
  'device_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull(),
    /** First characters of the token, so tokens can be told apart in a list */
    tokenPrefix: text('token_prefix').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('device_tokens_hash_idx').on(t.tokenHash),
    index('device_tokens_user_idx').on(t.userId),
  ],
)

export const vehiclesRelations = relations(vehicles, ({ many }) => ({
  maintenance: many(maintenanceRecords),
  projectItems: many(projectItems),
  diagnosticSessions: many(diagnosticSessions),
}))

export const diagnosticSessionsRelations = relations(
  diagnosticSessions,
  ({ one }) => ({
    vehicle: one(vehicles, {
      fields: [diagnosticSessions.vehicleId],
      references: [vehicles.id],
    }),
  }),
)

export const maintenanceRecordsRelations = relations(
  maintenanceRecords,
  ({ one }) => ({
    vehicle: one(vehicles, {
      fields: [maintenanceRecords.vehicleId],
      references: [vehicles.id],
    }),
  }),
)

export const projectItemsRelations = relations(projectItems, ({ one }) => ({
  vehicle: one(vehicles, {
    fields: [projectItems.vehicleId],
    references: [vehicles.id],
  }),
}))
