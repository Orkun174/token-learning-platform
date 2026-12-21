import { StrictMode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import { GitHubCallbackView } from "./GitHubCallbackView"

describe("GitHubCallbackView", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/auth/callback")
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("exchanges code once even under StrictMode and strips code/state from URL", async () => {
    window.history.replaceState({}, "", "/auth/callback?code=gh-code-123&state=st-456")
    const onAuthenticated = vi.fn()
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: "jwt-gh", userId: "u-gh", role: "USER" }),
    })
    vi.stubGlobal("fetch", fetchMock)

    render(
      <StrictMode>
        <GitHubCallbackView
          onAuthenticated={onAuthenticated}
          onBackToSignIn={vi.fn()}
        />
      </StrictMode>,
    )

    expect(window.location.search).toBe("")
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/github/callback",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ code: "gh-code-123", state: "st-456" }),
      }),
    )
  })

  it("shows friendly message for access_denied query error", async () => {
    window.history.replaceState({}, "", "/auth/callback?error=access_denied")
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    render(
      <GitHubCallbackView
        onAuthenticated={vi.fn()}
        onBackToSignIn={vi.fn()}
      />,
    )

    expect(window.location.search).toBe("")
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/denied access|cancelled/i)
    expect(alert).toHaveTextContent("access_denied")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows API detail for INVALID_OAUTH_STATE", async () => {
    window.history.replaceState({}, "", "/auth/callback?code=bad&state=stale")
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        detail: "State mismatch",
        code: "INVALID_OAUTH_STATE",
      }),
    })
    vi.stubGlobal("fetch", fetchMock)

    render(
      <GitHubCallbackView
        onAuthenticated={vi.fn()}
        onBackToSignIn={vi.fn()}
      />,
    )

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/expired or could not be verified/i)
    expect(alert).toHaveTextContent("INVALID_OAUTH_STATE")
  })
})