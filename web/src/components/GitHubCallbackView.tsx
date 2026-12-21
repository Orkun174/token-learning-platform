import { useEffect, useRef, useState } from "react"
import { ApiError, exchangeGitHubCallback } from "../api/auth"
import type { AuthSession } from "../types/api"

interface GitHubCallbackViewProps {
  onAuthenticated: (session: AuthSession) => void
  onBackToSignIn: () => void
}

function formatOAuthError(code?: string, detail?: string): string {
  const normalizedCode = code?.trim()
  switch (normalizedCode) {
    case "access_denied":
      return "GitHub sign-in was cancelled. You denied access to your account. (access_denied)"
    case "provider_unavailable":
      return "GitHub sign-in is temporarily unavailable. Please try again in a moment. (provider_unavailable)"
    case "INVALID_OAUTH_STATE":
      return "Your sign-in session expired or could not be verified. Please start GitHub sign-in again. (INVALID_OAUTH_STATE)"
    default:
      if (detail && normalizedCode) return `${detail} (${normalizedCode})`
      if (detail) return detail
      if (normalizedCode) return `GitHub sign-in failed (${normalizedCode})`
      return "GitHub sign-in failed. Please try again."
  }
}

export function GitHubCallbackView({
  onAuthenticated,
  onBackToSignIn,
}: GitHubCallbackViewProps) {
  const handledRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get("error")
    const oauthErrorDescription = params.get("error_description") ?? undefined
    const code = params.get("code")
    const state = params.get("state") ?? undefined

    if (window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname)
    }

    if (oauthError) {
      setError(formatOAuthError(oauthError, oauthErrorDescription))
      return
    }

    if (!code) {
      setError("Missing authorization code from GitHub. Please try signing in again.")
      return
    }

    void exchangeGitHubCallback({ code, state })
      .then((session) => {
        onAuthenticated(session)
      })
      .catch((err) => {
        if (err instanceof ApiError) {
          setError(formatOAuthError(err.code, err.message))
        } else {
          setError("GitHub sign-in failed. Please try again.")
        }
      })
  }, [onAuthenticated])

  return (
    <section className="signin-card" aria-labelledby="github-callback-heading">
      <h2 id="github-callback-heading">Completing GitHub sign-in…</h2>
      {error ? (
        <>
          <p className="error-banner" role="alert">
            {error}
          </p>
          <button className="btn btn-google" type="button" onClick={onBackToSignIn}>
            Back to Sign In
          </button>
        </>
      ) : (
        <p className="muted" role="status">
          Verifying your GitHub account…
        </p>
      )}
    </section>
  )
}