import { Link } from '@tanstack/react-router'
import { CarFront, ClipboardList, Plus, Wrench, type LucideIcon } from 'lucide-react'

import { useGarageAlerts } from '@/components/garage/garageAlertsContext'

const LINKS: {
  to: '/' | '/projects' | '/service'
  label: string
  icon: LucideIcon
  exact?: boolean
}[] = [
  { to: '/', label: 'Collection', icon: CarFront, exact: true },
  { to: '/projects', label: 'Projects', icon: ClipboardList },
  { to: '/service', label: 'Service', icon: Wrench },
]

function ServiceCount() {
  const { openCount } = useGarageAlerts()
  if (!openCount) return null
  return (
    <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger-soft px-1 text-xs font-semibold text-danger-fg">
      {openCount > 9 ? '9+' : openCount}
    </span>
  )
}

export default function GarageAppNav({
  variant,
}: {
  variant: 'header' | 'mobile'
}) {
  const { openCount } = useGarageAlerts()

  if (variant === 'header') {
    return (
      <nav className="hidden h-full items-center gap-1 md:flex" aria-label="Garage">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            activeOptions={link.exact ? { exact: true } : undefined}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-fg-2 transition hover:bg-raised hover:text-fg"
            activeProps={{
              className:
                '!text-fg after:absolute after:inset-x-3 after:-bottom-[13px] after:h-0.5 after:rounded-full after:bg-accent',
            }}
          >
            {link.label}
            {link.to === '/service' ? <ServiceCount /> : null}
          </Link>
        ))}
      </nav>
    )
  }

  const [collection, projects, service] = LINKS
  const item = (link: (typeof LINKS)[number]) => {
    const Icon = link.icon
    return (
      <Link
        to={link.to}
        activeOptions={link.exact ? { exact: true } : undefined}
        className="group relative flex h-13 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium text-fg-3"
        activeProps={{
          className:
            '!text-fg [&_svg]:text-accent before:absolute before:-top-[7px] before:h-[3px] before:w-7 before:rounded-b before:bg-accent',
        }}
      >
        <Icon className="size-[22px]" />
        {link.label}
        {link.to === '/service' && openCount > 0 ? (
          <span className="count-badge !right-[calc(50%-22px)]">{openCount > 9 ? '9+' : openCount}</span>
        ) : null}
      </Link>
    )
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-2 pt-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      aria-label="Garage"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4 items-center">
        <li>{item(collection)}</li>
        <li>{item(projects)}</li>
        <li className="flex justify-center">
          <Link
            to="/"
            search={{ add: true }}
            aria-label="Add vehicle"
            className="grid size-12 place-items-center rounded-[14px] bg-accent text-accent-ink shadow-[0_6px_18px_-4px_rgb(77_141_255/0.55)]"
          >
            <Plus className="size-6" />
          </Link>
        </li>
        <li>{item(service)}</li>
      </ul>
    </nav>
  )
}
