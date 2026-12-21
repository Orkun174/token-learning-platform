import { useState, type FormEvent } from "react"
import { buildAuthUrl, loginWithOAuth } from "../api/auth"
import { ApiError } from "../api/client"
import type { AuthSession, OAuthProvider } from "../types/api"

interface SignInViewProps {
  onAuthenticated?: (session: AuthSession) => void
  onSignedIn?: (session: AuthSession) => void
  fetchImpl?: typeof fetch
  stubMode?: boolean
  redirectTo?: (url: string) => void
}

export function SignInView({
  onAuthenticated,
  onSignedIn,
  fetchImpl = fetch,
  stubMode = false,
  redirectTo = (url: string) => window.location.assign(url),
}: SignInViewProps) {
  const handleAuthenticated = onAuthenticated ?? onSignedIn ?? (() => {})
  const [token, setToken] = useState("oauth2_demo_token")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitLogin(provider: OAuthProvider, explicitToken?: string) {
    setBusy(true)
    setError(null)
    try {
      const authToken = (explicitToken ?? token).trim()
      const session = await loginWithOAuth({ provider, token: authToken }, fetchImpl)
      handleAuthenticated(session)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code ? `${err.message} (${err.code})` : err.message)
      } else {
        setError("Sign-in failed. Please try again.")
      }
    } finally {
      setBusy(false)
    }
  }

  function handleGitHubSignIn() {
    if (stubMode) {
      void submitLogin("github")
      return
    }
    setError(null)
    redirectTo(buildAuthUrl("/api/auth/github/start"))
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault()
    void submitLogin("google")
  }

  return (
    <section className="signin-card" aria-labelledby="signin-heading">
      <span className="badge">Peer-to-Peer Token Learning</span>
      <h2 id="signin-heading">Sign in to your learning workspace</h2>
      <p className="muted">
        Authenticate with your Google or GitHub account to book 1-on-1 peer lessons or publish your own.
      </p>
      <div className="welcome-grant-box" role="note">
        <strong>First-time sign-in bonus (WELCOME_GRANT):</strong> New accounts automatically receive{" "}
        <strong>10 starter tokens</strong> in their double-entry wallet.
      </div>
      <div className="oauth-actions">
        {stubMode ? (
          <button
            className="btn btn-google"
            type="button"
            disabled={busy}
            onClick={() => void submitLogin("google")}
          >
            Continue with Google
          </button>
        ) : null}
        <button
          className="btn btn-github"
          type="button"
          disabled={busy}
          onClick={handleGitHubSignIn}
        >
          Continue with GitHub
        </button>
      </div>
      {stubMode ? (
        <>
          <div className="demo-actions" role="group" aria-label="Demo accounts">
            <button
              className="btn btn-demo"
              type="button"
              disabled={busy}
              onClick={() => void submitLogin("github", "demo-pupil")}
            >
              Demo Pupil
            </button>
            <button
              className="btn btn-demo"
              type="button"
              disabled={busy}
              onClick={() => void submitLogin("github", "demo-educator")}
            >
              Demo Educator
            </button>
            <button
              className="btn btn-demo"
              type="button"
              disabled={busy}
              onClick={() => void submitLogin("github", "demo-admin")}
            >
              Demo Admin
            </button>
          </div>
          <form className="token-form" onSubmit={handleFormSubmit}>
            <label htmlFor="oauth-token-input">OAuth Provider Access Token</label>
            <input
              id="oauth-token-input"
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste Google or GitHub OAuth token"
            />
          </form>
        </>
      ) : null}
      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}