import { useCallback, useEffect, useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { getMyProfile, updateMyProfile } from "../api/users"
import type { AuthSession, AvailabilitySlot, DayOfWeek, ProfileUpdateRequest, UserProfile } from "../types/api"

interface ProfileViewProps {
  session: AuthSession
  onUnauthorized: () => void
}

const DAYS: ReadonlyArray<DayOfWeek> = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]

function parseList(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
}

function sameStringList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, idx) => item === b[idx])
}

function sameAvailability(a: AvailabilitySlot[], b: AvailabilitySlot[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (slot, idx) =>
        slot.dayOfWeek === b[idx].dayOfWeek &&
        slot.startTime === b[idx].startTime &&
        slot.endTime === b[idx].endTime,
    )
  )
}

export function ProfileView({ session, onUnauthorized }: ProfileViewProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [displayName, setDisplayName] = useState("")
  const [bio, setBio] = useState("")
  const [skillsText, setSkillsText] = useState("")
  const [interestsText, setInterestsText] = useState("")
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([])
  const [newDay, setNewDay] = useState<DayOfWeek>("MON")
  const [newStart, setNewStart] = useState("18:00")
  const [newEnd, setNewEnd] = useState("20:00")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getMyProfile(session)
      setProfile(data)
      setDisplayName(data.displayName ?? "")
      setBio(data.bio ?? "")
      setSkillsText((data.skills ?? []).join(", "))
      setInterestsText((data.interests ?? []).join(", "))
      setAvailability(data.availability ?? [])
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Could not load profile.")
    } finally {
      setLoading(false)
    }
  }, [session, onUnauthorized])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  function handleAddSlot() {
    setAvailability((prev) => [...prev, { dayOfWeek: newDay, startTime: newStart, endTime: newEnd }])
  }

  function handleRemoveSlot(index: number) {
    setAvailability((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSavedNotice(null)

    const payload: ProfileUpdateRequest = {}
    const nextDisplayName = displayName.trim()
    const nextBio = bio.trim()
    const nextSkills = parseList(skillsText)
    const nextInterests = parseList(interestsText)

    if (nextDisplayName !== (profile?.displayName ?? "") && nextDisplayName !== "") {
      payload.displayName = nextDisplayName
    }
    if (nextBio !== (profile?.bio ?? "")) {
      payload.bio = nextBio
    }
    if (!sameStringList(nextSkills, profile?.skills ?? [])) {
      payload.skills = nextSkills
    }
    if (!sameStringList(nextInterests, profile?.interests ?? [])) {
      payload.interests = nextInterests
    }
    if (!sameAvailability(availability, profile?.availability ?? [])) {
      payload.availability = availability
    }

    if (Object.keys(payload).length === 0) {
      setSaving(false)
      setSavedNotice("No changes to save.")
      return
    }

    try {
      const updated = await updateMyProfile(session, payload)
      setProfile(updated)
      setDisplayName(updated.displayName ?? "")
      setBio(updated.bio ?? "")
      setSkillsText((updated.skills ?? []).join(", "))
      setInterestsText((updated.interests ?? []).join(", "))
      setAvailability(updated.availability ?? [])
      setSavedNotice("Profile updated.")
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Failed to update profile.")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <p className="muted" role="status">
        Loading profile...
      </p>
    )
  }

  return (
    <section className="panel" aria-labelledby="profile-heading">
      <h2 id="profile-heading">My Profile</h2>
      <p className="muted">
        User ID: {profile?.userId ?? session.userId} · Role: {profile?.role ?? session.role ?? "USER"}
      </p>
      {error ? (
        <div className="error-banner" role="alert">
          <span>{error}</span>{" "}
          <button type="button" className="btn-secondary" onClick={() => void loadProfile()} disabled={loading}>
            Retry
          </button>
        </div>
      ) : null}
      {savedNotice ? (
        <p className="status-banner" role="status">
          {savedNotice}
        </p>
      ) : null}
      <form onSubmit={(e) => void handleSubmit(e)} className="stack">
        <label htmlFor="profile-display-name">Display name</label>
        <input
          id="profile-display-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={saving}
        />

        <label htmlFor="profile-bio">Bio</label>
        <textarea
          id="profile-bio"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          disabled={saving}
        />

        <label htmlFor="profile-skills">Skills (comma-separated)</label>
        <input
          id="profile-skills"
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Math, Python, React"
          disabled={saving}
        />

        <label htmlFor="profile-interests">Interests (comma-separated)</label>
        <input
          id="profile-interests"
          value={interestsText}
          onChange={(e) => setInterestsText(e.target.value)}
          placeholder="Algorithms, UI Design"
          disabled={saving}
        />

        <fieldset className="sub-panel">
          <legend>Availability</legend>
          <div className="actions">
            <label htmlFor="availability-day">Day</label>
            <select
              id="availability-day"
              value={newDay}
              onChange={(e) => setNewDay(e.target.value as DayOfWeek)}
              disabled={saving}
            >
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>
            <label htmlFor="availability-start">Start</label>
            <input
              id="availability-start"
              type="time"
              value={newStart}
              onChange={(e) => setNewStart(e.target.value)}
              disabled={saving}
            />
            <label htmlFor="availability-end">End</label>
            <input
              id="availability-end"
              type="time"
              value={newEnd}
              onChange={(e) => setNewEnd(e.target.value)}
              disabled={saving}
            />
            <button type="button" className="btn" onClick={handleAddSlot} disabled={saving}>
              Add slot
            </button>
          </div>
          {availability.length === 0 ? (
            <p className="muted">No availability slots added.</p>
          ) : (
            <ul className="stack">
              {availability.map((slot, index) => (
                <li key={`${slot.dayOfWeek}-${slot.startTime}-${slot.endTime}-${index}`}>
                  <span>
                    {slot.dayOfWeek} {slot.startTime}–{slot.endTime}
                  </span>{" "}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleRemoveSlot(index)}
                    disabled={saving}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving..." : "Save profile"}
        </button>
      </form>
    </section>
  )
}