import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { SignInView } from "./SignInView"

describe("SignInView", () => {
  it("hides quick demo buttons when stub mode is disabled", () => {
    render(<SignInView onAuthenticated={vi.fn()} stubMode={false} />)
    expect(screen.queryByRole("button", { name: "Demo Pupil" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Demo Educator" })).toBeNull()
  })

  it("signs in with quick Demo Pupil and Demo Educator buttons when stub mode is enabled", async () => {
    const onAuthenticated = vi.fn()
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { provider: string; token: string }
      return new Response(
        JSON.stringify({ accessToken: `jwt-${body.token}`, userId: `usr-${body.token}`, role: "USER", isNewUser: true }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    }) as unknown as typeof fetch

    render(<SignInView onAuthenticated={onAuthenticated} fetchImpl={fetchMock} stubMode={true} />)

    fireEvent.click(screen.getByRole("button", { name: "Demo Pupil" }))
    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith({ accessToken: "jwt-demo-pupil", userId: "usr-demo-pupil", role: "USER", isNewUser: true })
    })

    fireEvent.click(screen.getByRole("button", { name: "Demo Educator" }))
    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith({ accessToken: "jwt-demo-educator", userId: "usr-demo-educator", role: "USER", isNewUser: true })
    })
  })
})
