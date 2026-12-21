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
})