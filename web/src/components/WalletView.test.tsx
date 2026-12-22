import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "../api/client"
import * as walletApi from "../api/wallet"
import type { AuthSession } from "../types/api"
import { WalletView } from "./WalletView"

const session: AuthSession = { accessToken: "tok", userId: "u-1", role: "USER" }

describe("WalletView", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("shows loading state, then renders balance and empty state when no transactions exist", async () => {
    vi.spyOn(walletApi, "getWalletBalance").mockResolvedValue({ userId: "u-1", tokenBalance: 10, heldTokens: 0 })
    vi.spyOn(walletApi, "listWalletTransactions").mockResolvedValue([])

    render(<WalletView session={session} onUnauthorized={vi.fn()} />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading ledger...")
    expect(await screen.findByTestId("available-balance")).toHaveTextContent("10 tokens")
    expect(screen.getByTestId("held-tokens")).toHaveTextContent("0 tokens")
    expect(screen.getByText("No token transactions yet.")).toBeInTheDocument()
  })

  it("shows error banner and retries when loading fails", async () => {
    const balSpy = vi
      .spyOn(walletApi, "getWalletBalance")
      .mockRejectedValueOnce(new Error("Wallet service offline"))
      .mockResolvedValueOnce({ userId: "u-1", tokenBalance: 15, heldTokens: 5 })
    vi.spyOn(walletApi, "listWalletTransactions").mockResolvedValue([
      { id: "t-1", type: "ESCROW_HOLD", amount: -5, bookingId: "b-1", createdAt: "2026-12-20T12:00:00Z" },
    ])

    render(<WalletView session={session} onUnauthorized={vi.fn()} />)

    expect(await screen.findByRole("alert")).toHaveTextContent("Wallet service offline")
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))

    await waitFor(() => expect(balSpy).toHaveBeenCalledTimes(2))
    expect(await screen.findByTestId("available-balance")).toHaveTextContent("15 tokens")
    expect(screen.getByText("Escrow Hold")).toBeInTheDocument()
    expect(screen.getByText("-5 tokens")).toBeInTheDocument()
  })

  it("calls onUnauthorized on 401", async () => {
    vi.spyOn(walletApi, "getWalletBalance").mockRejectedValue(new ApiError(401, "Unauthorized"))
    vi.spyOn(walletApi, "listWalletTransactions").mockResolvedValue([])
    const onUnauthorized = vi.fn()

    render(<WalletView session={session} onUnauthorized={onUnauthorized} />)

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1))
  })
})
