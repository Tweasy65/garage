import { ChevronLeft } from 'lucide-react'
import { Link, Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'

import GarageRouteError from '@/components/garage/GarageRouteError'
import PageShell from '@/components/garage/PageShell'
import VehicleDetailTabs, {
  parseVehicleDetailTab,
  type VehicleDetailTab,
} from '@/components/garage/VehicleDetailTabs'
import VehicleHero from '@/components/garage/VehicleHero'
import { parseTruthyFlag } from '@/lib/searchParams'
import { getVehicle } from '@/server/vehicles'

export type VehicleDetailSearch = {
  tab?: VehicleDetailTab
  edit?: boolean
  log?: boolean
}

export const Route = createFileRoute('/vehicles/$vehicleId')({
  validateSearch: (search: Record<string, unknown>): VehicleDetailSearch => {
    const tab = parseVehicleDetailTab(search.tab)
    return {
      tab: tab === 'specs' ? undefined : tab,
      edit: parseTruthyFlag(search.edit),
      log: parseTruthyFlag(search.log),
    }
  },
  loader: ({ params }) => getVehicle({ data: { id: params.vehicleId } }),
  component: VehicleLayout,
  errorComponent: (props) => (
    <GarageRouteError
      {...props}
      backTo="/"
      backLabel="Back to collection"
    />
  ),
})

function VehicleLayout() {
  const { vehicle } = Route.useLoaderData()
  const search = Route.useSearch()
  const tab = parseVehicleDetailTab(search.tab)
  const navigate = useNavigate({ from: '/vehicles/$vehicleId' })
  const activeTab =
    tab === 'project' && !vehicle.isProject ? 'specs' : tab

  function openEdit() {
    void navigate({ search: (prev) => ({ ...prev, edit: true }) })
  }

  function openLogService() {
    void navigate({ search: (prev) => ({ ...prev, tab: 'service', log: true }) })
  }

  function openMedia() {
    void navigate({ search: (prev) => ({ ...prev, tab: 'media', edit: true }) })
  }

  return (
    <PageShell>
      <Link to="/" className="btn-ghost btn-sm -ml-3">
        <ChevronLeft />
        Collection
      </Link>
      <VehicleHero
        vehicle={vehicle}
        onEdit={openEdit}
        onLogService={openLogService}
        onManageMedia={openMedia}
      />
      <div className="card overflow-hidden">
        <VehicleDetailTabs
          vehicleId={vehicle.id}
          active={activeTab}
          isProject={vehicle.isProject}
          project={{
            done: vehicle.projectItems.filter((item) => item.done).length,
            total: vehicle.projectItems.length,
          }}
          search={{ edit: search.edit, log: search.log }}
        />
        <Outlet />
      </div>
    </PageShell>
  )
}
