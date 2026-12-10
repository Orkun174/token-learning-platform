import {
  DEFAULT_SUGGESTED_PRICE,
  priceIndicator,
  priceRange,
  suggestPrice,
} from './pricing';

describe('suggestPrice', () => {
  it('returns the default price when there are no listings', () => {
    expect(suggestPrice([])).toBe(DEFAULT_SUGGESTED_PRICE);
  });

  it('returns the rounded average of the prices', () => {
    expect(suggestPrice([8, 10, 13])).toBe(10);
  });
});

describe('priceRange', () => {
  it('returns 5-15 for a suggested price of 10', () => {
    expect(priceRange(10)).toEqual({ minPrice: 5, maxPrice: 15 });
  });

  it('keeps the range inside 50% for odd prices', () => {
    expect(priceRange(7)).toEqual({ minPrice: 4, maxPrice: 10 });
  });
});

describe('priceIndicator', () => {
  it('returns BELOW_AVERAGE for a price under 90% of the average', () => {
    expect(priceIndicator(8, 10)).toBe('BELOW_AVERAGE');
  });

  it('returns AROUND_AVERAGE for prices within 10% of the average', () => {
    expect(priceIndicator(9, 10)).toBe('AROUND_AVERAGE');
    expect(priceIndicator(10, 10)).toBe('AROUND_AVERAGE');
    expect(priceIndicator(11, 10)).toBe('AROUND_AVERAGE');
  });

  it('returns ABOVE_AVERAGE for a price over 110% of the average', () => {
    expect(priceIndicator(12, 10)).toBe('ABOVE_AVERAGE');
  });
});
