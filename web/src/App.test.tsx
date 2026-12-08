import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import App from "./App"

describe("App and 01-sign-in flow", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.history.pushState({}, "", "/")
    vi.restoreAllMocks()
  })

  it("renders the sign-in screen with OAuth providers, WELCOME_GRANT notice, and API status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: "ok" }) }))
    render(<App />)
    expect(screen.getByRole("heading", { name: "Token Learning Platform" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue with GitHub" })).toBeInTheDocument()
    expect(screen.getByText(/WELCOME_GRANT/i)).toBeInTheDocument()
    expect(await screen.findByText("API online")).toBeInTheDocument()
  })

  it("authenticates via GitHub OAuth, shows welcome grant toast, navigates tabs, and signs out", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/health") return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: "ok" }) })
      if (url === "/api/auth/login") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ accessToken: "jwt-123", userId: "usr-101", role: "USER", isNewUser: true }),
        })
      }
      return Promise.reject(new Error("Unexpected URL"))
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }))

    expect(await screen.findByRole("heading", { name: "Lesson Search" })).toBeInTheDocument()
    expect(screen.getByText(/10 starter tokens \(WELCOME_GRANT\)/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Wallet" }))
    expect(screen.getByRole("heading", { name: "Wallet" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Sign Out" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument())
  })

  it("displays backend Problem code on 401 INVALID_PROVIDER_TOKEN", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/health") return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: "ok" }) })
      return Promise.resolve({
        ok: false,
        status: 401,
        json: () => Promise.resolve({ title: "Invalid provider token", status: 401, code: "INVALID_PROVIDER_TOKEN" }),
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid provider token (INVALID_PROVIDER_TOKEN)")
  })
})
