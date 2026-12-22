import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as adminDisputesApi from "../api/adminDisputes"
import type { AuthSession, Dispute } from "../types/api"
import { AdminDisputesView } from "./AdminDisputesView"

const adminSession: AuthSession = { accessToken: "tok", userId: "admin-1", role: "ADMIN" }

const openDispute: Dispute = {
  id: "d-1",
  bookingId: "b-1",
  reason: "EDUCATOR_ABSENT",
  details: "No one joined",
  status: "OPEN",
}

const resolvedDispute: Dispute = {
  id: "d-2",
  bookingId: "b-2",
  reason: "OTHER",
  status: "RESOLVED_REFUND",
}

describe("AdminDisputesView", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("shows resolution buttons only for OPEN disputes and sends { decision, note }", async () => {
    vi.spyOn(adminDisputesApi, "listAdminDisputes").mockResolvedValue([openDispute, resolvedDispute])
    const resolveSpy = vi
      .spyOn(adminDisputesApi, "resolveAdminDispute")
      .mockResolvedValue({ ...openDispute, status: "RESOLVED_REFUND" })

    render(<AdminDisputesView session={adminSession} onUnauthorized={vi.fn()} />)

    await screen.findByText(/Dispute #d-1/)
    expect(screen.getAllByRole("button", { name: "Refund" })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "Release" })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "No-show" })).toHaveLength(1)

    fireEvent.change(screen.getByLabelText("Resolution note (optional)"), {
      target: { value: "Verified absence" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Refund" }))

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(adminSession, "d-1", {
        decision: "RESOLVED_REFUND",
        note: "Verified absence",
      })
    })
  })

  it("does not include REJECTED in the status filter", async () => {
    vi.spyOn(adminDisputesApi, "listAdminDisputes").mockResolvedValue([])
    render(<AdminDisputesView session={adminSession} onUnauthorized={vi.fn()} />)

    const select = await screen.findByLabelText("Filter disputes by status")
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.value)
    expect(options).toEqual(["", "OPEN", "RESOLVED_REFUND", "RESOLVED_RELEASE"])
    expect(screen.getByText("No disputes found.")).toBeInTheDocument()
  })

  it("shows loading status, retries on failure, and blocks non-admin users", async () => {
    const listSpy = vi
      .spyOn(adminDisputesApi, "listAdminDisputes")
      .mockRejectedValueOnce(new Error("Disputes unavailable"))
      .mockResolvedValueOnce([openDispute])

    render(<AdminDisputesView session={adminSession} onUnauthorized={vi.fn()} />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading disputes...")
    expect(await screen.findByRole("alert")).toHaveTextContent("Disputes unavailable")

    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(listSpy).toHaveBeenCalledTimes(2))
    await screen.findByText(/Dispute #d-1/)

    render(<AdminDisputesView session={{ ...adminSession, role: "USER" }} onUnauthorized={vi.fn()} />)
    expect(screen.getByText("Admin access is required to view disputes.")).toBeInTheDocument()
  })
})