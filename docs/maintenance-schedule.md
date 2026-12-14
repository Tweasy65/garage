# Maintenance interval checks

Garage evaluates due items whenever the signed-in home page loads. There is no background cron yet.

## What we check today

For each service a car tracks, Garage works out one due point from the latest matching record:

1. **Explicit due date / mileage** on that record (`nextDueDate`, `nextDueMileage`) wins.
2. Otherwise the **interval** from that record's date and odometer reading. Defaults:
   - Oil change: 5,000 miles or 6 months
   - Tire rotation: 7,500 miles or 12 months
   - Inspection: 12 months

   Each car can override these, or stop tracking a service, from **Schedule** on its Service tab (`vehicles.service_schedule`).
3. **Other services** (coolant flush, belts…) are tracked only when their latest record has a next-due date or mileage.

Then:

- **Overdue:** past the date or at/over the mileage.
- **Due soon:** within 30 days or 500 miles.
- **Next:** the nearest service that isn't due yet, shown as "Next: …" on the car page and on collection rows with nothing due.
- **Never logged:** a tracked service with no record. Listed softly so the clock can start. It is not an overdue badge.

Only overdue and due-soon count toward the Service badge. Rules live in `src/lib/maintenanceAlerts.ts`; tests in `maintenanceAlerts.test.ts`.

## Snoozing

The "⋯" on a due row snoozes it for 2 weeks, 1 month or 3 months (`vehicles.alert_snoozes`), or stops tracking that service on the car. The car page lists active snoozes with an Undo. Logging the service clears its snooze.

## How to keep this accurate

- Log services with the type dropdown (`Oil change`, not free-text nicknames) so matching stays reliable.
- Set **next due mileage / date** on a record when you know a shop's recommendation.
- Keep **odometer** current when you add a record or edit the vehicle.

## Next steps (not built yet)

- Cloudflare Cron Worker (daily) that recomputes alerts and optionally emails / pushes.
