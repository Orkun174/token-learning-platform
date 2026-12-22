import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import App from "./App"

const SAMPLE_LESSON = {
  id: "lsn-301",
  educatorId: "edu-202",
  educatorRating: 4.8,
  subject: "Linear Algebra",
  level: "INTERMEDIATE",
  durationMinutes: 60,
  price: 12,
  suggestedPrice: 10,
  priceIndicator: "AROUND_AVERAGE",
  description: "Eigenvalues and matrix diagonalization.",
}

function jsonRes(body: unknown, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
}

describe("Token Learning Platform Web MVP", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.history.replaceState({}, "", "/")
    vi.restoreAllMocks()
    vi.stubEnv("VITE_AUTH_PROVIDER_MODE", "stub")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("renders sign-in screen and displays backend Problem code on 401", async () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) =>
      String(input) === "/api/health"
        ? jsonRes({ status: "ok" })
        : jsonRes({ title: "Invalid provider token", status: 401, code: "INVALID_PROVIDER_TOKEN" }, 401),
    ))
    render(<App />)
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument()
    expect(await screen.findByText("API online")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid provider token (INVALID_PROVIDER_TOKEN)")
  })

  it("completes sign-in, lesson search, booking request, lifecycle actions, and wallet view", async () => {
    const bookingPending = {
      id: "bkg-9901",
      lessonId: "lsn-301",
      pupilId: "usr-101",
      educatorId: "edu-202",
      startsAt: "2026-12-10T10:00:00Z",
      endsAt: "2026-12-10T11:00:00Z",
      tokenCost: 12,
      status: "PENDING",
      meetingLink: null,
      disputeDeadline: null,
    }
    let bookingsList: typeof bookingPending[] = []
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = (init?.method ?? "GET").toUpperCase()
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url === "/api/auth/login") return jsonRes({ accessToken: "jwt-123", userId: "usr-101", role: "USER", isNewUser: true })
      if (url.startsWith("/api/lessons")) return jsonRes([SAMPLE_LESSON])
      if (url === "/api/bookings" && method === "GET") return jsonRes(bookingsList)
      if (url === "/api/bookings" && method === "POST") {
        bookingsList = [bookingPending]
        return jsonRes(bookingPending, 201)
      }
      if (url === "/api/bookings/bkg-9901/cancel" && method === "POST") {
        bookingsList = [{ ...bookingPending, status: "CANCELLED" }]
        return jsonRes(bookingsList[0])
      }
      if (url === "/api/wallet/balance") return jsonRes({ userId: "usr-101", tokenBalance: 40, heldTokens: 10 })
      if (url.startsWith("/api/wallet/transactions")) {
        return jsonRes([{ id: "txn-1", type: "WELCOME_GRANT", amount: 10, bookingId: null, createdAt: "2026-12-08T12:00:00Z" }])
      }
      return Promise.reject(new Error(url))
    }))
    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
    expect(await screen.findByText("Linear Algebra")).toBeInTheDocument()
    expect(screen.getByText(/10 starter tokens \(WELCOME_GRANT\)/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "View & Book" }))
    fireEvent.change(screen.getByLabelText("Preferred Start Time"), { target: { value: "2026-12-10T10:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Request Booking" }))
    expect(await screen.findByText(/bkg-9901/i)).toBeInTheDocument()
    expect(screen.getByText("Request sent. Tokens are held only after the educator confirms.")).toBeInTheDocument()
    expect(screen.getByTestId("topbar-balance")).toHaveTextContent("40 tokens")
    fireEvent.click(screen.getByRole("button", { name: "Cancel Booking" }))
    expect(await screen.findByText("CANCELLED")).toBeInTheDocument()
    expect(screen.queryByText("Request sent. Tokens are held only after the educator confirms.")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Wallet" }))
    expect(await screen.findByTestId("available-balance")).toHaveTextContent("40 tokens")
    expect(await screen.findByTestId("held-tokens")).toHaveTextContent("10 tokens")
    expect(screen.getByText("Welcome Grant")).toBeInTheDocument()
  })

  it("fetches price suggestion and creates a new lesson listing", async () => {
    window.localStorage.setItem("tlp.auth.session", JSON.stringify({ accessToken: "jwt-edu", userId: "edu-202", role: "USER" }))
    window.history.pushState({}, "", "/lessons/new")
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url.startsWith("/api/lessons/price-suggestion")) {
        return jsonRes({ subject: "Calculus", level: "BEGINNER", suggestedPrice: 10, minPrice: 5, maxPrice: 15 })
      }
      if (url === "/api/lessons" && init?.method === "POST") {
        return jsonRes({ ...SAMPLE_LESSON, id: "lsn-302", subject: "Calculus", level: "BEGINNER", price: 10 }, 201)
      }
      if (url.startsWith("/api/lessons")) {
        return jsonRes([{ ...SAMPLE_LESSON, id: "lsn-302", subject: "Calculus", level: "BEGINNER", price: 10 }])
      }
      return Promise.reject(new Error(url))
    }))
    render(<App />)
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Calculus" } })
    fireEvent.click(screen.getByRole("button", { name: "Get Suggested Price" }))
    expect(await screen.findByText(/Suggested: 10 tokens \(Allowed: 5–15 tokens\)/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Publish Lesson" }))
    await waitFor(() => expect(screen.getByRole("heading", { name: "Find a Lesson" })).toBeInTheDocument())
    expect(await screen.findByText("Calculus")).toBeInTheDocument()
  })

  it("loads bookings automatically on sign-in", async () => {
    const b = {
      id: "bkg-9902",
      lessonId: "lsn-301",
      pupilId: "usr-101",
      educatorId: "edu-202",
      startsAt: "2026-12-12T10:00:00Z",
      endsAt: "2026-12-12T11:00:00Z",
      tokenCost: 12,
      status: "CONFIRMED",
      meetingLink: "https://meet.jit.si/bkg-9902",
      disputeDeadline: null,
    }
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url === "/api/auth/login") return jsonRes({ accessToken: "jwt-123", userId: "usr-101", role: "USER", isNewUser: false })
      if (url.startsWith("/api/bookings") && (!init?.method || init.method === "GET")) return jsonRes([b])
      if (url.startsWith("/api/lessons")) return jsonRes([SAMPLE_LESSON])
      return Promise.reject(new Error(url))
    }))
    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
    expect(await screen.findByText("Linear Algebra")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "My Bookings" }))
    expect(await screen.findByText(/bkg-9902/i)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Join lesson" })).toHaveAttribute("href", "https://meet.jit.si/bkg-9902")
  })

  it("returns to SignInView when Back to Sign In is clicked from /auth/callback", async () => {
    window.history.replaceState({}, "", "/auth/callback?error=access_denied")
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) =>
      String(input) === "/api/health" ? jsonRes({ status: "ok" }) : Promise.reject(new Error(String(input))),
    ))

    render(<App />)

    const backBtn = await screen.findByRole("button", { name: /back to sign in/i })
    fireEvent.click(backBtn)

    expect(window.location.pathname).toBe("/sign-in")
    expect(screen.getByRole("button", { name: "Continue with GitHub" })).toBeInTheDocument()
  })

  it("shows user display name in the topbar menu and updates it after saving profile", async () => {
    window.localStorage.setItem("tlp.auth.session", JSON.stringify({ accessToken: "jwt-u1", userId: "usr-101", role: "USER" }))
    window.history.pushState({}, "", "/profile")
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = (init?.method ?? "GET").toUpperCase()
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url === "/api/users/me" && method === "GET") {
        return jsonRes({ userId: "usr-101", displayName: "Yusuf Enes", bio: "", skills: [], interests: [], availability: [], role: "USER" })
      }
      if (url === "/api/users/me" && method === "PATCH") {
        return jsonRes({ userId: "usr-101", displayName: "Yusuf E.", bio: "", skills: [], interests: [], availability: [], role: "USER" })
      }
      return Promise.reject(new Error(url))
    }))

    render(<App />)

    expect(await screen.findByText("Yusuf Enes")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Yusuf E." } })
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }))
    expect(await screen.findByText("Yusuf E.")).toBeInTheDocument()
  })
})