export type OAuthProvider = "google" | "github"
export type UserRole = "USER" | "ADMIN"

export interface LoginRequest {
  provider: OAuthProvider
  token: string
}

export interface AuthSession {
  accessToken: string
  userId: string
  role?: UserRole
  isNewUser?: boolean
}

export interface ProblemDetail {
  title: string
  status: number
  code?: string
  detail?: string
}

export type AppRoute = "/sign-in" | "/lessons" | "/lessons/new" | "/bookings" | "/wallet"
