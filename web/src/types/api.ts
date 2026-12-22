export type OAuthProvider = "google" | "github"
export type UserRole = "USER" | "ADMIN"
export type LessonLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
export type PriceIndicator = "BELOW_AVERAGE" | "AROUND_AVERAGE" | "ABOVE_AVERAGE"
export type LedgerEntryType = "WELCOME_GRANT" | "ESCROW_HOLD" | "ESCROW_RELEASE" | "ESCROW_REFUND" | "CONTENT_REWARD" | "ADMIN_CORRECTION"
export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW" | "DISPUTED"
export type DisputeReason = "EDUCATOR_ABSENT" | "LESSON_NOT_DELIVERED" | "OTHER"
export type AppRoute = "/sign-in" | "/lessons" | "/lessons/new" | "/bookings" | "/wallet" | "/profile" | "/admin"
export type DisputeStatus = "OPEN" | "RESOLVED_REFUND" | "RESOLVED_RELEASE"
export type DisputeResolutionAction = "REFUND" | "RELEASE" | "REJECT"
export type DisputeResolutionDecision = "RESOLVED_REFUND" | "RESOLVED_RELEASE" | "NO_SHOW"
export type DayOfWeek = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN"

export interface AvailabilitySlot {
  dayOfWeek: DayOfWeek
  startTime: string
  endTime: string
}

export interface UserProfile {
  userId: string
  email?: string | null
  displayName?: string | null
  bio?: string | null
  skills?: string[]
  interests?: string[]
  availability?: AvailabilitySlot[]
  role?: UserRole
}

export interface ProfileUpdateRequest {
  displayName?: string
  bio?: string
  skills?: string[]
  interests?: string[]
  availability?: AvailabilitySlot[]
}

export interface Dispute {
  id: string
  bookingId: string
  reason: DisputeReason
  details?: string | null
  status: DisputeStatus
  createdAt?: string
  resolvedAt?: string | null
}

export interface ResolveDisputeRequest {
  decision: DisputeResolutionDecision
  note?: string
}

export interface LoginRequest { provider: OAuthProvider; token: string }
export interface AuthSession { accessToken: string; userId: string; role?: UserRole; isNewUser?: boolean }
export interface ProblemDetail { title: string; status: number; code?: string; detail?: string }
export interface WalletBalance { userId: string; tokenBalance: number; heldTokens: number }
export interface LedgerEntry { id: string; type: LedgerEntryType; amount: number; bookingId?: string | null; createdAt: string }
export interface NewLessonListing { subject: string; level: LessonLevel; durationMinutes: number; price: number; description?: string }
export interface LessonListing extends NewLessonListing { id: string; educatorId: string; educatorName?: string; educatorRating?: number; suggestedPrice: number; priceIndicator: PriceIndicator }
export interface PriceSuggestion { subject: string; level: LessonLevel; suggestedPrice: number; minPrice: number; maxPrice: number }
export interface NewBooking { lessonId: string; startsAt: string }
export interface Booking { id: string; lessonId: string; pupilId: string; educatorId: string; startsAt: string; endsAt: string; tokenCost: number; status: BookingStatus; meetingLink?: string | null; disputeDeadline?: string | null }
export interface NewDispute { reason: DisputeReason; details?: string }
export interface NewRating { score: number; comment?: string }
