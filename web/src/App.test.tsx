import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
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
    window.history.pushState({}, "", "/")
    vi.restoreAllMocks()
  })

  it("renders sign-in screen and displays backend Problem code on 401", async () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/health") return jsonRes({ status: "ok" })
      return jsonRes({ title: "Invalid provider token", status: 401, code: "INVALID_PROVIDER_TOKEN" }, 401)
    }))
    render(<App />)
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument()
    expect(await screen.findByText("API online")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid provider token (INVALID_PROVIDER_TOKEN)")
  })

  it("completes sign-in, lesson search, booking request, lifecycle actions, and wallet view", async () => {
    const bookingPending = { id: "bkg-9901", lessonId: "lsn-301", pupilId: "usr-101", educatorId: "edu-202", startsAt: "2026-12-10T10:00:00Z", endsAt: "2026-12-10T11:00:00Z", tokenCost: 12, status: "PENDING", meetingLink: null, disputeDeadline: null }
    const bookingCancelled = { ...bookingPending, status: "CANCELLED" }
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url === "/api/auth/login") return jsonRes({ accessToken: "jwt-123", userId: "usr-101", role: "USER", isNewUser: true })
      if (url.startsWith("/api/lessons")) return jsonRes([SAMPLE_LESSON])
      if (url === "/api/bookings" && init?.method === "POST") return jsonRes(bookingPending, 201)
      if (url === "/api/bookings/bkg-9901/cancel" && init?.method === "POST") return jsonRes(bookingCancelled)
      if (url === "/api/wallet/balance") return jsonRes({ userId: "usr-101", tokenBalance: 40, heldTokens: 10 })
      if (url.startsWith("/api/wallet/transactions")) return jsonRes([{ id: "txn-1", type: "WELCOME_GRANT", amount: 10, bookingId: null, createdAt: "2026-12-08T12:00:00Z" }])
      return Promise.reject(new Error(`Unexpected URL: ${url}`))
    }))

  it("fetches price suggestion and creates a new lesson listing", async () => {
    window.localStorage.setItem("tlp.auth.session", JSON.stringify({ accessToken: "jwt-edu", userId: "edu-202", role: "USER" }))
    window.history.pushState({}, "", "/lessons/new")
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === "/api/health") return jsonRes({ status: "ok" })
      if (url.startsWith("/api/lessons/price-suggestion")) return jsonRes({ subject: "Calculus", level: "BEGINNER", suggestedPrice: 10, minPrice: 5, maxPrice: 15 })
      if (url === "/api/lessons" && init?.method === "POST") return jsonRes({ ...SAMPLE_LESSON, id: "lsn-302", subject: "Calculus", level: "BEGINNER", price: 10 }, 201)
      if (url.startsWith("/api/lessons")) return jsonRes([{ ...SAMPLE_LESSON, id: "lsn-302", subject: "Calculus", level: "BEGINNER", price: 10 }])
      return Promise.reject(new Error(`Unexpected URL: ${url}`))
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<App />)
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Calculus" } })
    fireEvent.click(screen.getByRole("button", { name: "Get Suggested Price" }))
    expect(await screen.findByText(/Suggested: 10 tokens \(Allowed: 5–15 tokens\)/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Publish Lesson" }))
    await waitFor(() => expect(screen.getByRole("heading", { name: "Find a Lesson" })).toBeInTheDocument())
    expect(await screen.findByText("Calculus")).toBeInTheDocument()
  })
})
