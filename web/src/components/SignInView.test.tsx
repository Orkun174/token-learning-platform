import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { SignInView } from "./SignInView"

describe("SignInView", () => {
  it("redirects directly to /api/auth/github/start outside stub mode", () => {
    const redirectTo = vi.fn()
    const fetchImpl = vi.fn()

    render(
      <SignInView
        onSignedIn={vi.fn()}
        fetchImpl={fetchImpl as unknown as typeof fetch}
        redirectTo={redirectTo}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }))

    expect(redirectTo).toHaveBeenCalledTimes(1)
    expect(redirectTo).toHaveBeenCalledWith("/api/auth/github/start")
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "Demo Pupil" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Demo Educator" })).not.toBeInTheDocument()
  })

  it("uses /api/auth/login when stubMode is enabled", async () => {
    const onSignedIn = vi.fn()
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: "jwt-stub", userId: "u-1", role: "USER" }),
    })

    render(
      <SignInView
        onSignedIn={onSignedIn}
        stubMode
        fetchImpl={fetchImpl as unknown as typeof fetch}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }))

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/auth/login")
  })

  it("signs in with demo-pupil token when Demo Pupil is clicked in stub mode", async () => {
    const onAuthenticated = vi.fn()
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: "jwt-pupil", userId: "demo-pupil", role: "USER" }),
    })

    render(
      <SignInView
        onAuthenticated={onAuthenticated}
        stubMode
        fetchImpl={fetchImpl as unknown as typeof fetch}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Demo Pupil" }))

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1))
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ provider: "github", token: "demo-pupil" }),
      }),
    )
  })

  it("signs in with demo-educator token when Demo Educator is clicked in stub mode", async () => {
    const onAuthenticated = vi.fn()
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: "jwt-edu", userId: "demo-educator", role: "USER" }),
    })

    render(
      <SignInView
        onAuthenticated={onAuthenticated}
        stubMode
        fetchImpl={fetchImpl as unknown as typeof fetch}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Demo Educator" }))

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1))
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ provider: "github", token: "demo-educator" }),
      }),
    )
  })
})