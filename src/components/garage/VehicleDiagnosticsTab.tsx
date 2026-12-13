import LiveDiagnostics from '@/components/garage/LiveDiagnostics'
import type { VehicleDetail } from '@/lib/vehicleTypes'

export default function VehicleDiagnosticsTab({ vehicle }: { vehicle: VehicleDetail }) {
  const vin = vehicle.vin?.trim() || null

  return (
    <div role="tabpanel" id="vehicle-tab-diagnostics" aria-labelledby="tab-diagnostics">
      <div className="section-header">
        <div>
          <p className="label-caps">Diagnostics</p>
          <h2 className="mt-1 text-base font-semibold">Scans & live data</h2>
        </div>
      </div>

      <div className="section-body space-y-6">
        {!vin ? (
          <p className="text-sm text-garage-muted">
            Add this car's VIN under Specs so obd-tools can tell it's this car. Until then the
            live view shows whichever car the adapter is plugged into.
          </p>
        ) : null}
        <LiveDiagnostics vin={vin} />
      </div>
    </div>
  )
}
