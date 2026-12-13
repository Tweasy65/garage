import { SignInButton, UserButton, useAuth } from '@clerk/tanstack-react-start'

import { signInUrl, usesAuthHub } from '@/lib/authHub'

const clerkAppearance = {
  variables: {
    colorBackground: '#15171a',
    colorInputBackground: '#1d2024',
    colorInputText: '#f1f3f5',
    colorText: '#f1f3f5',
    colorTextSecondary: '#8f959e',
    colorNeutral: '#32363c',
    colorPrimary: '#4d8dff',
    borderRadius: '0.5rem',
  },
  elements: {
    avatarBox: 'size-8',
    userButtonPopoverCard: 'bg-garage-panel border border-garage-border',
  },
}

export default function HeaderUser() {
  const { isLoaded, userId } = useAuth()
  if (!isLoaded) {
    return <div className="size-8 rounded-full border border-line bg-raised" />
  }
  if (userId) {
    return <UserButton appearance={clerkAppearance} />
  }
  if (usesAuthHub) {
    return (
      <a
        href={signInUrl(typeof window === 'undefined' ? 'https://garage.bartonhome.dev/' : window.location.href)}
        className="btn"
      >
        Sign in
      </a>
    )
  }
  return (
    <SignInButton mode="modal">
      <button type="button" className="btn">
        Sign in
      </button>
    </SignInButton>
  )
}
