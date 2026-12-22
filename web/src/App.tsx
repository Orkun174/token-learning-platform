import { BrandLogo } from "./components/BrandLogo"
import { useCallback, useEffect, useState } from "react"
import { clearStoredSession, loadStoredSession, saveStoredSession } from "./api/auth"
import { getMyProfile } from "./api/users"
import { getWalletBalance } from "./api/wallet"
import { ApiStatus } from "./components/ApiStatus"
import { CreateLessonView } from "./components/CreateLessonView"
import { GitHubCallbackView } from "./components/GitHubCallbackView"
import { LessonDetailView } from "./components/LessonDetailView"
import { LessonSearchView } from "./components/LessonSearchView"
import { MyBookingsView } from "./components/MyBookingsView"
import { SignInView } from "./components/SignInView"
import { WalletView } from "./components/WalletView"
import type { AppRoute, AuthSession, Booking, LessonListing, WalletBalance } from "./types/api"
import { AdminDisputesView } from "./components/AdminDisputesView"
import { ProfileView } from "./components/ProfileView"

const NAV_ITEMS: ReadonlyArray<{ route: AppRoute; label: string }> = [
  { route: "/lessons", label: "Lesson Search" },
  { route: "/lessons/new", label: "Create Lesson" },
  { route: "/bookings", label: "My Bookings" },
  { route: "/wallet", label: "Wallet" },
  { route: "/profile", label: "Profile" },
]

function resolveInitialRoute(session: AuthSession | null): AppRoute {
  if (!session) return "/sign-in"
  const path = window.location.pathname
  if (path === "/admin" && session.role === "ADMIN") return "/admin"
  const match = NAV_ITEMS.find((item) => item.route === path)
  return match ? match.route : "/lessons"
}

export function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession())
  const [displayName, setDisplayName] = useState("")
  const [route, setRoute] = useState<AppRoute>(() => resolveInitialRoute(loadStoredSession()))
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false)
  const [bookingNotice, setBookingNotice] = useState<string | null>(null)
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null)
  const [selectedLesson, setSelectedLesson] = useState<LessonListing | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
const [isGitHubCallback, setIsGitHubCallback] = useState(
    () => window.location.pathname === "/auth/callback",
  )
  const isStubAuthMode = import.meta.env.VITE_AUTH_PROVIDER_MODE === "stub"
useEffect(() => {
  const handlePopState = () => {
    setIsGitHubCallback(window.location.pathname === "/auth/callback")
    setRoute(resolveInitialRoute(session))
  }
  window.addEventListener("popstate", handlePopState)
  return () => window.removeEventListener("popstate", handlePopState)
}, [session])

  const navigate = useCallback((nextRoute: AppRoute) => {
    setSelectedLesson(null)
    setBookingNotice(null)
    setRoute(nextRoute)
    if (window.location.pathname !== nextRoute) window.history.pushState({}, "", nextRoute)
  }, [])

  const handleAuthenticated = useCallback((newSession: AuthSession) => {
    saveStoredSession(newSession)
    setSession(newSession)
    setIsGitHubCallback(false)
    setShowWelcomeBanner(Boolean(newSession.isNewUser))
    navigate("/lessons")
  }, [navigate])

  const refreshBalance = useCallback(() => {
    if (!session) return
    void getWalletBalance(session)
      .then((bal) => setWalletBalance(bal))
      .catch(() => {
        // Ignore when balance cannot be fetched yet.
      })
  }, [session])

  useEffect(() => {
    if (!session) return
    let active = true
    void getWalletBalance(session)
      .then((bal) => {
        if (active) setWalletBalance(bal)
      })
      .catch(() => {
        // Ignore when balance cannot be fetched yet.
      })
    return () => {
      active = false
    }
  }, [session, route])

  useEffect(() => {
    if (!session) return
    let active = true
    void getMyProfile(session)
      .then((profile) => {
        if (active) setDisplayName(profile.displayName?.trim() ?? "")
      })
      .catch(() => {
        // Keep userId fallback when profile lookup is unavailable.
      })
    return () => {
      active = false
    }
  }, [session])

  const handleBookingActivity = useCallback(() => {
    setBookingNotice(null)
    refreshBalance()
  }, [refreshBalance])

  const handleSignOut = useCallback(() => {
    clearStoredSession()
    setSession(null)
    setDisplayName("")
    setWalletBalance(null)
    setBookingNotice(null)
    setSelectedLesson(null)
    setBookings([])
    setShowWelcomeBanner(false)
    navigate("/sign-in")
  }, [navigate])

  function upsertBooking(booking: Booking) {
    setBookings((prev) => [booking, ...prev.filter((item) => item.id !== booking.id)])
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="topbar">
        <div className="brand"><BrandLogo /><ApiStatus /></div>
        {session ? (
          <nav className="topnav" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.route}
                type="button"
                className={route === item.route ? "nav-btn active" : "nav-btn"}
                aria-current={route === item.route ? "page" : undefined}
                onClick={() => navigate(item.route)}
              >
                {item.label}
              </button>
            ))}
            {session.role === "ADMIN" ? (
              <button
                type="button"
                className={route === "/admin" ? "nav-btn active" : "nav-btn"}
                aria-current={route === "/admin" ? "page" : undefined}
                onClick={() => navigate("/admin")}
              >
                Admin
              </button>
            ) : null}
            {walletBalance ? (
              <button
                type="button"
                className="balance-pill"
                data-testid="topbar-balance"
                onClick={() => navigate("/wallet")}
              >
                {walletBalance.tokenBalance} tokens
              </button>
            ) : null}
            <span className="user-pill">{displayName || session.userId}</span>
            <button type="button" className="nav-btn signout-btn" onClick={handleSignOut}>Sign Out</button>
          </nav>
        ) : null}
      </header>
      <main id="main-content" className="app-main">
        {isGitHubCallback ? (
          <GitHubCallbackView
            onAuthenticated={handleAuthenticated}
            onBackToSignIn={() => {
              window.history.replaceState({}, "", "/sign-in")
              setIsGitHubCallback(false)
              setRoute("/sign-in")
            }}
          />
       ) : !session ? <SignInView onAuthenticated={handleAuthenticated} stubMode={isStubAuthMode} /> : (
          <>
            {showWelcomeBanner ? (
              <div className="welcome-toast" role="status">
                <span>Welcome! 10 starter tokens (WELCOME_GRANT) were credited to your wallet.</span>
                <button type="button" className="dismiss-btn" onClick={() => setShowWelcomeBanner(false)}>Dismiss</button>
              </div>
            ) : null}
            {bookingNotice ? (
              <div className="welcome-toast" role="status">
                <span>{bookingNotice}</span>
                <button type="button" className="dismiss-btn" onClick={() => setBookingNotice(null)}>Dismiss</button>
              </div>
            ) : null}
            {route === "/lessons" && selectedLesson ? (
              <LessonDetailView
                session={session}
                lesson={selectedLesson}
                onBack={() => setSelectedLesson(null)}
                onBooked={(booking) => {
                  upsertBooking(booking)
                  navigate("/bookings")
                  setBookingNotice("Request sent. Tokens are held only after the educator confirms.")
                }}
                onUnauthorized={handleSignOut}
              />
            ) : null}
            {route === "/lessons" && !selectedLesson ? (
              <LessonSearchView session={session} onSelectLesson={setSelectedLesson} onCreateNew={() => navigate("/lessons/new")} onUnauthorized={handleSignOut} />
            ) : null}
            {route === "/lessons/new" ? (
              <CreateLessonView session={session} onCreated={() => navigate("/lessons")} onUnauthorized={handleSignOut} />
            ) : null}
            {route === "/bookings" ? (
              <MyBookingsView session={session} bookings={bookings} onSetBookings={setBookings} onUpsertBooking={upsertBooking} onBalanceChange={handleBookingActivity} onUnauthorized={handleSignOut} />
            ) : null}
            {route === "/wallet" ? <WalletView session={session} onUnauthorized={handleSignOut} /> : null}
            {route === "/profile" ? <ProfileView session={session} onUnauthorized={handleSignOut} onProfileUpdated={(profile) => setDisplayName(profile.displayName?.trim() ?? "")} /> : null}
{route === "/admin" ? <AdminDisputesView session={session} onUnauthorized={handleSignOut} /> : null}
          </>
        )}
      </main>
    </div>
  )
}

export default App