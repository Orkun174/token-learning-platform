export type BookingStatus =
  'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | 'DISPUTED';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'DISPUTED',
];

/** Matches `components.schemas.NewBooking` in openapi.yaml. */
export interface NewBookingDto {
  lessonId?: unknown;
  startsAt?: unknown;
}

export interface NewDisputeDto {
  reason?: unknown;
  details?: unknown;
}

export interface NewRatingDto {
  score?: unknown;
  comment?: unknown;
}

/** Matches `components.schemas.Booking` in openapi.yaml. */
export interface Booking {
  id: string;
  lessonId: string;
  pupilId: string;
  educatorId: string;
  startsAt: string;
  endsAt: string;
  tokenCost: number;
  status: BookingStatus;
  meetingLink: string | null;
  disputeDeadline: string | null;
}

export interface Dispute {
  id: string;
  bookingId: string;
  openedBy: string;
  reason: DisputeReason;
  details: string | null;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
}

export interface Rating {
  id: string;
  bookingId: string;
  fromUserId: string;
  toUserId: string;
  score: number;
  comment: string | null;
  createdAt: string;
}

export type DisputeReason =
  'EDUCATOR_ABSENT' | 'LESSON_NOT_DELIVERED' | 'OTHER';
