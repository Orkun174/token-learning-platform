import { useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { loginWithOAuth, startGitHubAuth } from "../api/auth"
import type { AuthSession, OAuthProvider } from "../types/api"

interface SignInViewProps {
  onAuthenticated: (session: AuthSession) => void
  fetchImpl?: typeof fetch
  stubMode?: boolean
}

const isStubAuthEnabled = import.meta.env.VITE_AUTH_PROVIDER_MODE === "stub"

export function SignInView({ onAuthenticated, fetchImpl, stubMode = isStubAuthEnabled }: SignInViewProps) {
  const [provider, setProvider] = useState<OAuthProvider>("google")
  const [token, setToken] = useState("oauth2_demo_token")
  const [submitting, setSubmitting] = useState(false)
  const [githubBusy, setGithubBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitLogin(selectedProvider: OAuthProvider, rawToken: string = token) {
    const trimmed = rawToken.trim()
    if (!trimmed) {
      setError("Please enter an OAuth provider access token or choose a quick demo account.")
      return
    }
    setProvider(selectedProvider)
    setSubmitting(true)
    setError(null)
    try {
      const session = await loginWithOAuth({ provider: selectedProvider, token: trimmed }, fetchImpl)
      onAuthenticated(session)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code ? `${err.message} (${err.code})` : err.message)
      } else {
        setError("Unable to reach the authentication service. Please try again.")
      }
    } finally {
      setSubmitting(false)
    }
  }

  const isGitHubOAuthRedirectEnabled =
  !stubMode && import.meta.env.VITE_GITHUB_OAUTH_ENABLED === "true"

async function handleGitHubSignIn() {
  if (!isGitHubOAuthRedirectEnabled) {
    void submitLogin("github")
    return
  }
  setGithubBusy(true)
  setError(null)
  try {
    const { url } = await startGitHubAuth(fetchImpl)
    window.location.assign(url)
  } catch (err) {
    if (err instanceof ApiError) {
      setError(err.code ? `${err.message} (${err.code})` : err.message)
    } else {
      setError("Could not start GitHub sign-in. Please try again.")
    }
    setGithubBusy(false)
  }
}

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitLogin(provider)
  }

  const busy = submitting || githubBusy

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
        <button type="button" className="btn btn-google" disabled={busy} onClick={() => void submitLogin("google")}>
          {submitting && provider === "google" ? "Signing in..." : "Continue with Google"}
        </button>
        <button type="button" className="btn btn-github" disabled={busy} onClick={() => void handleGitHubSignIn()}>
          {githubBusy
            ? "Redirecting to GitHub..."
            : submitting && provider === "github"
              ? "Signing in..."
              : "Continue with GitHub"}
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
          disabled={busy}
        />
      </form>

      {stubMode ? (
        <div className="oauth-actions" aria-label="Quick demo sign-in">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => void submitLogin("github", "demo-pupil")}
          >
            Demo Pupil
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => void submitLogin("github", "demo-educator")}
          >
            Demo Educator
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}