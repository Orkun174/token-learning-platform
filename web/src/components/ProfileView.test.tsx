import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as usersApi from "../api/users"
import type { AuthSession, UserProfile } from "../types/api"
import { ProfileView } from "./ProfileView"

const userSession: AuthSession = { accessToken: "tok", userId: "u-1", role: "USER" }

const initialProfile: UserProfile = {
  userId: "u-1",
  displayName: "",
  bio: "",
  skills: [],
  interests: [],
  availability: [],
  role: "USER",
}

describe("ProfileView", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("renders userId and sends only changed fields (omitting empty displayName)", async () => {
    vi.spyOn(usersApi, "getMyProfile").mockResolvedValue(initialProfile)
    const updateSpy = vi.spyOn(usersApi, "updateMyProfile").mockResolvedValue({
      ...initialProfile,
      bio: "CS student",
      skills: ["Python"],
      interests: ["AI"],
      availability: [{ dayOfWeek: "MON", startTime: "18:00", endTime: "20:00" }],
    })

    render(<ProfileView session={userSession} onUnauthorized={vi.fn()} />)

    await screen.findByText(/User ID: u-1/)
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "CS student" } })
    fireEvent.change(screen.getByLabelText("Skills (comma-separated)"), { target: { value: "Python" } })
    fireEvent.change(screen.getByLabelText("Interests (comma-separated)"), { target: { value: "AI" } })
    fireEvent.click(screen.getByRole("button", { name: "Add slot" }))
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(userSession, {
        bio: "CS student",
        skills: ["Python"],
        interests: ["AI"],
        availability: [{ dayOfWeek: "MON", startTime: "18:00", endTime: "20:00" }],
      })
    })
  })

  it("shows loading status, retries on load error, and surfaces API validation error codes", async () => {
    const getSpy = vi
      .spyOn(usersApi, "getMyProfile")
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce(initialProfile)

    render(<ProfileView session={userSession} onUnauthorized={vi.fn()} />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading profile...")
    expect(await screen.findByRole("alert")).toHaveTextContent("Network down")

    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2))
    await screen.findByText(/User ID: u-1/)

    expect(screen.getByText("No availability slots added.")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "Unsaved draft bio" } })
    fireEvent.click(screen.getByRole("button", { name: "Add slot" }))
    expect(screen.getByText("MON 18:00–20:00")).toBeInTheDocument()

    const { ApiError } = await import("../api/client")
    vi.spyOn(usersApi, "updateMyProfile").mockRejectedValueOnce(
      new ApiError(400, "Invalid request", "INVALID_AVAILABILITY_RANGE", "endTime must be after startTime"),
    )
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("INVALID_AVAILABILITY_RANGE")
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Bio")).toHaveValue("Unsaved draft bio")

    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    expect(screen.getByText("No availability slots added.")).toBeInTheDocument()
  })
})