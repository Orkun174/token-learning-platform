import { fireEvent, render, screen } from "@testing-library/react"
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

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/auth/login")
  })
})