import { useEffect, useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { getMyProfile, updateMyProfile } from "../api/users"
import type { AuthSession, UserProfile } from "../types/api"

interface ProfileViewProps {
  session: AuthSession
  onUnauthorized: () => void
}

export function ProfileView({ session, onUnauthorized }: ProfileViewProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [displayName, setDisplayName] = useState("")
  const [bio, setBio] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    void getMyProfile(session)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setDisplayName(data.displayName ?? "")
        setBio(data.bio ?? "")
      })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) return onUnauthorized()
        setError(err instanceof ApiError ? err.message : "Could not load profile.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [session, onUnauthorized])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSavedNotice(null)
    try {
      const updated = await updateMyProfile(session, { displayName: displayName.trim(), bio: bio.trim() })
      setProfile(updated)
      setSavedNotice("Profile updated.")
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Failed to update profile.")
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="muted">Loading profile...</p>

  return (
    <section className="panel" aria-labelledby="profile-heading">
      <h2 id="profile-heading">My Profile</h2>
      <p className="muted">User ID: {profile?.id ?? session.userId} · Role: {profile?.role ?? session.role ?? "USER"}</p>
      {error ? <p className="error-banner" role="alert">{error}</p> : null}
      {savedNotice ? <p className="status-banner" role="status">{savedNotice}</p> : null}
      <form onSubmit={(e) => void handleSubmit(e)} className="stack">
        <label htmlFor="profile-display-name">Display name</label>
        <input id="profile-display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={saving} />
        <label htmlFor="profile-bio">Bio</label>
        <textarea id="profile-bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} disabled={saving} />
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving..." : "Save profile"}</button>
      </form>
    </section>
  )
}