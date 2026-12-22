import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { getMyProfile, updateMyProfile } from "../api/users"
import type { AuthSession, AvailabilitySlot, DayOfWeek, ProfileUpdateRequest, UserProfile } from "../types/api"

interface ProfileViewProps {
  session: AuthSession
  onUnauthorized: () => void
  onProfileUpdated?: (profile: UserProfile) => void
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

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const base = err.detail ? `${err.message}: ${err.detail}` : err.message
    return err.code ? `${base} (${err.code})` : base
  }
  return err instanceof Error ? err.message : fallback
}

export function ProfileView({ session, onUnauthorized, onProfileUpdated }: ProfileViewProps) {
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
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const onUnauthorizedRef = useRef(onUnauthorized)
  const onProfileUpdatedRef = useRef(onProfileUpdated)
  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized
    onProfileUpdatedRef.current = onProfileUpdated
  }, [onUnauthorized, onProfileUpdated])

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setSaveError(null)
    try {
      const data = await getMyProfile(session)
      setProfile(data)
      setDisplayName(data.displayName ?? "")
      setBio(data.bio ?? "")
      setSkillsText((data.skills ?? []).join(", "))
      setInterestsText((data.interests ?? []).join(", "))
      setAvailability(data.availability ?? [])
      onProfileUpdatedRef.current?.(data)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorizedRef.current()
      setLoadError(formatApiError(err, "Could not load profile."))
    } finally {
      setLoading(false)
    }
  }, [session])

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
    setSaveError(null)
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
      onProfileUpdatedRef.current?.(updated)
      setSavedNotice("Profile updated.")
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setSaveError(formatApiError(err, "Failed to update profile."))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <section className="card" aria-labelledby="profile-heading">
        <p className="eyebrow">Account &amp; Availability</p>
        <h2 id="profile-heading">My Profile</h2>
        <p className="loading-state" role="status">
          Loading profile...
        </p>
      </section>
    )
  }

  return (
    <section className="card" aria-labelledby="profile-heading">
      <p className="eyebrow">Account &amp; Availability</p>
      <h2 id="profile-heading">My Profile</h2>
      <p className="muted">
        User ID: {profile?.userId ?? session.userId} · Role: {profile?.role ?? session.role ?? "USER"}
      </p>
      {loadError ? (
        <div className="error-banner" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-secondary" onClick={() => void loadProfile()} disabled={loading}>
            Retry
          </button>
        </div>
      ) : null}
      {saveError ? (
        <p className="error-banner" role="alert">
          {saveError}
        </p>
      ) : null}
      {savedNotice ? (
        <p className="success-banner" role="status">
          {savedNotice}
        </p>
      ) : null}
      <form onSubmit={(e) => void handleSubmit(e)} className="stack-form">
        <label className="field" htmlFor="profile-display-name">
          <span>Display name</span>
          <input
            id="profile-display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={saving}
          />
        </label>

        <label className="field" htmlFor="profile-bio">
          <span>Bio</span>
          <textarea
            id="profile-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            disabled={saving}
          />
        </label>

        <div className="form-row">
          <label className="field" htmlFor="profile-skills">
            <span>Skills (comma-separated)</span>
            <input
              id="profile-skills"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Math, Python, React"
              disabled={saving}
            />
          </label>

          <label className="field" htmlFor="profile-interests">
            <span>Interests (comma-separated)</span>
            <input
              id="profile-interests"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="Algorithms, UI Design"
              disabled={saving}
            />
          </label>
        </div>

        <fieldset className="sub-panel">
          <legend>Availability</legend>
          <div className="availability-controls">
            <label className="field" htmlFor="availability-day">
              <span>Day</span>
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
            </label>
            <label className="field" htmlFor="availability-start">
              <span>Start</span>
              <input
                id="availability-start"
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="field" htmlFor="availability-end">
              <span>End</span>
              <input
                id="availability-end"
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                disabled={saving}
              />
            </label>
            <button type="button" className="btn-secondary" onClick={handleAddSlot} disabled={saving}>
              Add slot
            </button>
          </div>
          {availability.length === 0 ? (
            <p className="empty-state">No availability slots added.</p>
          ) : (
            <ul className="slot-list">
              {availability.map((slot, index) => (
                <li key={`${slot.dayOfWeek}-${slot.startTime}-${slot.endTime}-${index}`} className="slot-item">
                  <span>
                    {slot.dayOfWeek} {slot.startTime}–{slot.endTime}
                  </span>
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

        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving..." : "Save profile"}
        </button>
      </form>
    </section>
  )
}