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
