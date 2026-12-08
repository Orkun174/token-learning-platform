import { useEffect, useState } from "react"
import { clearStoredSession, loadStoredSession, saveStoredSession } from "./api/auth"
import { ApiStatus } from "./components/ApiStatus"
import { SignInView } from "./components/SignInView"
import type { AppRoute, AuthSession } from "./types/api"

const NAV_ITEMS: ReadonlyArray<{ route: AppRoute; label: string; screenCode: string }> = [
  { route: "/lessons", label: "Lesson Search", screenCode: "04-lesson-search" },
  { route: "/lessons/new", label: "Create Lesson", screenCode: "06-create-lesson" },
  { route: "/bookings", label: "My Bookings", screenCode: "07-my-bookings" },
  { route: "/wallet", label: "Wallet", screenCode: "03-wallet" },
]

function resolveInitialRoute(hasSession: boolean): AppRoute {
  if (!hasSession) return "/sign-in"
  const path = window.location.pathname
  const match = NAV_ITEMS.find((item) => item.route === path)
  return match ? match.route : "/lessons"
}

export function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession())
  const [route, setRoute] = useState<AppRoute>(() => resolveInitialRoute(Boolean(loadStoredSession())))
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false)

  useEffect(() => {
    const handlePopState = () => setRoute(resolveInitialRoute(Boolean(session)))
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [session])

  function navigate(nextRoute: AppRoute) {
    setRoute(nextRoute)
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, "", nextRoute)
    }
  }

  function handleAuthenticated(newSession: AuthSession) {
    saveStoredSession(newSession)
    setSession(newSession)
    setShowWelcomeBanner(Boolean(newSession.isNewUser))
    navigate("/lessons")
  }

  function handleSignOut() {
    clearStoredSession()
    setSession(null)
    setShowWelcomeBanner(false)
    navigate("/sign-in")
  }

  const activeNav = NAV_ITEMS.find((item) => item.route === route) ?? NAV_ITEMS[0]

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>Token Learning Platform</h1>
          <ApiStatus />
        </div>
        {session ? (
          <nav className="topnav" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.route}
                type="button"
                className={route === item.route ? "nav-btn active" : "nav-btn"}
                onClick={() => navigate(item.route)}
              >
                {item.label}
              </button>
            ))}
            <span className="user-pill">{session.userId}</span>
            <button type="button" className="nav-btn signout-btn" onClick={handleSignOut}>
              Sign Out
            </button>
          </nav>
        ) : null}
      </header>

      <main className="app-main">
        {!session ? (
          <SignInView onAuthenticated={handleAuthenticated} />
        ) : (
          <>
            {showWelcomeBanner ? (
              <div className="welcome-toast" role="status">
                <span>Welcome! 10 starter tokens (WELCOME_GRANT) were credited to your wallet.</span>
                <button type="button" className="dismiss-btn" onClick={() => setShowWelcomeBanner(false)}>
                  Dismiss
                </button>
              </div>
            ) : null}
            <section className="workspace-panel" aria-label={activeNav.label}>
              <h2>{activeNav.label}</h2>
              <p className="muted">
                Signed in as <strong>{session.userId}</strong> ({session.role ?? "USER"}). Active view:{" "}
                <code>{activeNav.screenCode}</code>.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default App
