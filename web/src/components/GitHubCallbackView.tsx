import { useEffect, useState } from "react"
import { exchangeGitHubCallback } from "../api/auth"
import { ApiError } from "../api/client"
import type { AuthSession } from "../types/api"

interface GitHubCallbackViewProps {
  onAuthenticated: (session: AuthSession) => void
  onBackToSignIn: () => void
}

export function GitHubCallbackView({ onAuthenticated, onBackToSignIn }: GitHubCallbackViewProps) {
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get("error_description") ?? params.get("error")
    const code = params.get("code")
    const state = params.get("state") ?? undefined

    if (oauthError) {
      setError(oauthError)
      return
    }
    if (!code) {
      setError("Missing authorization code from GitHub.")
      return
    }

    void exchangeGitHubCallback({ code, state })
      .then((session) => {
        if (!active) return
        window.history.replaceState({}, "", "/lessons")
        onAuthenticated(session)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof ApiError ? err.message : "Could not complete GitHub sign-in.")
      })

    return () => {
      active = false
    }
  }, [onAuthenticated])

  if (error) {
    return (
      <section className="panel" aria-labelledby="github-callback-error">
        <h2 id="github-callback-error">GitHub Sign-In Failed</h2>
        <p className="error-banner" role="alert">
          {error}
        </p>
        <button type="button" className="btn btn-primary" onClick={onBackToSignIn}>
          Back to Sign In
        </button>
      </section>
    )
  }

  return <p className="muted">Completing GitHub sign-in...</p>
}