/** Matches `components.schemas.NewRating` in openapi.yaml. */
export interface NewRatingDto {
  score?: unknown;
  comment?: unknown;
}

/** Matches `components.schemas.Rating` in openapi.yaml. */
export interface Rating {
  id: string;
  bookingId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment?: string;
}

export interface UserRatingSummary {
  userId: string;
  ratingAverage: number;
  ratingCount: number;
}
