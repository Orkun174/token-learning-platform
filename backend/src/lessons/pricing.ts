import type { LessonLevel } from './lessons.service';

export type PriceIndicator =
  'BELOW_AVERAGE' | 'AROUND_AVERAGE' | 'ABOVE_AVERAGE';

export interface PriceSuggestion {
  subject: string;
  level: LessonLevel;
  suggestedPrice: number;
  minPrice: number;
  maxPrice: number;
}

// Default price when there are no listings yet (PO decision, issue #113)
export const DEFAULT_SUGGESTED_PRICE = 10;
export const AROUND_AVERAGE_TOLERANCE = 0.1;

export function suggestPrice(prices: number[]): number {
  if (prices.length === 0) {
    return DEFAULT_SUGGESTED_PRICE;
  }
  let total = 0;
  for (const price of prices) {
    total = total + price;
  }
  return Math.round(total / prices.length);
}

export function priceRange(suggestedPrice: number): {
  minPrice: number;
  maxPrice: number;
} {
  const minPrice = Math.ceil(suggestedPrice * 0.5);
  const maxPrice = Math.floor(suggestedPrice * 1.5);
  return { minPrice, maxPrice };
}

export function priceIndicator(
  price: number,
  averagePrice: number,
): PriceIndicator {
  const lowerLimit = averagePrice * (1 - AROUND_AVERAGE_TOLERANCE);
  const upperLimit = averagePrice * (1 + AROUND_AVERAGE_TOLERANCE);
  if (price < lowerLimit) {
    return 'BELOW_AVERAGE';
  }
  if (price > upperLimit) {
    return 'ABOVE_AVERAGE';
  }
  return 'AROUND_AVERAGE';
}
