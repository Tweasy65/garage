import { useAuth } from '@clerk/tanstack-react-start'
import { Link } from '@tanstack/react-router'
import { CarFront, Plus } from 'lucide-react'

import CommandBar from '@/components/garage/CommandBar'
import GarageAlertsMenu from '@/components/garage/GarageAlertsMenu'
import GarageAppNav from '@/components/garage/GarageAppNav'
import HeaderUser from '@/integrations/clerk/header-user'

export default function Header() {
  const { userId } = useAuth()

  return (
    <>
      <header className="sticky top-0 z-30 h-15 border-b border-line-subtle bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center gap-3 px-4 md:gap-6 md:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="Garage collection">
            <span className="grid size-7 place-items-center rounded-[7px] bg-accent text-accent-ink">
              <CarFront className="size-4" />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight">Garage</span>
              <span className="hidden text-xs text-fg-3 sm:block">bartonhome.dev</span>
            </span>
          </Link>
          {userId ? <GarageAppNav variant="header" /> : null}
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
            {userId ? <CommandBar /> : null}
            {userId ? (
              <Link to="/" search={{ add: true }} className="btn-primary hidden md:inline-flex">
                <Plus />
                Add vehicle
              </Link>
            ) : null}
            {userId ? <GarageAlertsMenu /> : null}
            <HeaderUser />
          </div>
        </div>
      </header>
      {userId ? <GarageAppNav variant="mobile" /> : null}
    </>
  )
}
