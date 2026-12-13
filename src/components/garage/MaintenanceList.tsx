import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

import MaintenanceRecordDrawer, {
  type ListedMaintenanceRecord,
} from '@/components/garage/MaintenanceRecordDrawer'
import { formatDate, formatMiles, formatMoney } from '@/lib/format'
import type { MaintenanceInput } from '@/lib/vehicleTypes'

export default function MaintenanceList({
  records,
  showVehicle,
  onDelete,
  onUpdate,
}: {
  records: ListedMaintenanceRecord[]
  showVehicle?: boolean
  onDelete: (id: string) => void
  onUpdate: (id: string, values: MaintenanceInput) => Promise<void>
}) {
  const [selected, setSelected] = useState<ListedMaintenanceRecord | null>(null)

  if (records.length === 0) {
    return (
      <p className="px-5 py-6 text-sm text-fg-3">
        No maintenance records yet. Log an oil change to start the clock.
      </p>
    )
  }

  return (
    <>
      <div className="service-table-wrap hidden md:block">
        <table className="service-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Service</th>
              {showVehicle ? <th scope="col">Vehicle</th> : null}
              <th scope="col" className="text-right">
                Miles
              </th>
              <th scope="col" className="text-right">
                Cost
              </th>
              <th scope="col" className="w-8">
                <span className="sr-only">View</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr
                key={record.id}
                className="cursor-pointer"
                tabIndex={0}
                onClick={() => setSelected(record)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelected(record)
                  }
                }}
              >
                <td className="whitespace-nowrap tabular-nums text-fg-2">
                  {formatDate(record.date)}
                </td>
                <td className="font-medium">{record.type}</td>
                {showVehicle ? (
                  <td className="max-w-[14rem] truncate text-fg-2">
                    {record.vehicleLabel ?? '—'}
                  </td>
                ) : null}
                <td className="text-right tabular-nums">
                  {record.mileage != null ? formatMiles(record.mileage) : '—'}
                </td>
                <td className="text-right tabular-nums">
                  {formatMoney(record.costCents) || '—'}
                </td>
                <td className="text-garage-muted">
                  <ChevronRight className="size-4" aria-hidden />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line-subtle md:hidden">
        {records.map((record) => (
          <li key={record.id}>
            <button
              type="button"
              onClick={() => setSelected(record)}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 px-4 py-3 text-left transition hover:bg-white/[0.025]"
            >
              <span className="truncate font-medium">{record.type}</span>
              <span className="text-right font-semibold tabular-nums">
                {formatMoney(record.costCents) ?? '—'}
              </span>
              <span className="t-meta truncate">
                {[showVehicle ? record.vehicleLabel : null, record.mileage != null ? formatMiles(record.mileage) : null, record.serviceProvider]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span className="t-meta text-right tabular-nums">{formatDate(record.date)}</span>
            </button>
          </li>
        ))}
      </ul>

      <MaintenanceRecordDrawer
        record={selected}
        open={selected != null}
        onClose={() => setSelected(null)}
        onDelete={onDelete}
        onUpdate={onUpdate}
      />
    </>
  )
}
