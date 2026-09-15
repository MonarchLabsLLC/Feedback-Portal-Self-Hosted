"use client"

// OIDC authentication uses iron-session for server-side sessions
// and React Query (useAuth hook) for client-side state.
// This provider is kept for backwards compatibility but does nothing.
export function SessionProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
