import type { AvailabilitySlot } from '../users/users.repository';
import {
  availabilityTimeZone,
  DEFAULT_AVAILABILITY_TIME_ZONE,
  isAvailableIn,
  searchWindow,
} from './availability-window';

const ISTANBUL = 'Europe/Istanbul'; // UTC+3 all year
// 21 December 2026 is a Monday.
const MONDAY_EVENING: AvailabilitySlot[] = [
  { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
];

/** A window given as Istanbul times, written as UTC (Istanbul is 3 hours ahead). */
function istanbul(from: string, to: string) {
  return {
    from: new Date(`${from}:00+03:00`),
    to: new Date(`${to}:00+03:00`),
  };
}

describe('availabilityTimeZone (#199)', () => {
  it('is Europe/Istanbul when nothing is configured', () => {
    expect(availabilityTimeZone('')).toBe(DEFAULT_AVAILABILITY_TIME_ZONE);
    expect(availabilityTimeZone('   ')).toBe(DEFAULT_AVAILABILITY_TIME_ZONE);
    expect(availabilityTimeZone(undefined)).toBe(
      process.env.AVAILABILITY_TIME_ZONE?.trim() ||
        DEFAULT_AVAILABILITY_TIME_ZONE,
    );
  });

  it('uses a configured zone, and falls back for an unknown one', () => {
    expect(availabilityTimeZone('Europe/Berlin')).toBe('Europe/Berlin');
    expect(availabilityTimeZone('Not/AZone')).toBe(
      DEFAULT_AVAILABILITY_TIME_ZONE,
    );
  });
});

describe('searchWindow (#199)', () => {
  const from = new Date('2026-12-21T10:00:00Z');
  const to = new Date('2026-12-22T10:00:00Z');

  it('is undefined without from and to', () => {
    expect(searchWindow()).toBeUndefined();
  });

  it('uses both ends when both are given', () => {
    expect(searchWindow(from, to)).toEqual({ from, to });
  });

  it('looks one week ahead of a lone from, and one week back from a lone to', () => {
    expect(searchWindow(from, undefined)).toEqual({
      from,
      to: new Date('2026-12-28T10:00:00Z'),
    });
    expect(searchWindow(undefined, to)).toEqual({
      from: new Date('2026-12-15T10:00:00Z'),
      to,
    });
  });
});

describe('isAvailableIn (US-08, TC-18)', () => {
  it('is false for an educator without any slot', () => {
    expect(
      isAvailableIn(
        [],
        istanbul('2026-12-21T18:00', '2026-12-21T19:00'),
        ISTANBUL,
      ),
    ).toBe(false);
  });

  it('is true when the window lies inside a slot, or overlaps it', () => {
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T18:30', '2026-12-21T19:00'),
        ISTANBUL,
      ),
    ).toBe(true);
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T19:30', '2026-12-21T21:00'),
        ISTANBUL,
      ),
    ).toBe(true);
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T10:00', '2026-12-21T18:01'),
        ISTANBUL,
      ),
    ).toBe(true);
  });

  it('is false on another weekday or outside the slot hours', () => {
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-22T18:00', '2026-12-22T19:00'),
        ISTANBUL,
      ),
    ).toBe(false);
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T08:00', '2026-12-21T12:00'),
        ISTANBUL,
      ),
    ).toBe(false);
  });

  it('does not count a window that only touches the slot', () => {
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T20:00', '2026-12-21T21:00'),
        ISTANBUL,
      ),
    ).toBe(false);
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        istanbul('2026-12-21T17:00', '2026-12-21T18:00'),
        ISTANBUL,
      ),
    ).toBe(false);
  });

  it('finds a search for one exact time inside the slot, including its start', () => {
    const at = (time: string) => istanbul(time, time);
    expect(
      isAvailableIn(MONDAY_EVENING, at('2026-12-21T18:00'), ISTANBUL),
    ).toBe(true);
    expect(
      isAvailableIn(MONDAY_EVENING, at('2026-12-21T19:30'), ISTANBUL),
    ).toBe(true);
    expect(
      isAvailableIn(MONDAY_EVENING, at('2026-12-21T20:00'), ISTANBUL),
    ).toBe(false);
  });

  it('compares in the platform time zone, not in UTC', () => {
    // 15:30 UTC is 18:30 in Istanbul (inside the slot) but 15:30 in UTC.
    const window = {
      from: new Date('2026-12-21T15:30:00Z'),
      to: new Date('2026-12-21T16:00:00Z'),
    };

    expect(isAvailableIn(MONDAY_EVENING, window, ISTANBUL)).toBe(true);
    expect(isAvailableIn(MONDAY_EVENING, window, 'UTC')).toBe(false);
  });

  it('uses the day of the week of the platform zone near midnight', () => {
    // Sunday 22:00 UTC is already Monday 01:00 in Istanbul.
    const night: AvailabilitySlot[] = [
      { dayOfWeek: 'MON', startTime: '00:30', endTime: '02:00' },
    ];
    const window = {
      from: new Date('2026-12-20T22:00:00Z'),
      to: new Date('2026-12-20T22:30:00Z'),
    };

    expect(isAvailableIn(night, window, ISTANBUL)).toBe(true);
    expect(isAvailableIn(night, window, 'UTC')).toBe(false);
  });

  it('finds a slot on a later day of a multi-day window', () => {
    const friday: AvailabilitySlot[] = [
      { dayOfWeek: 'FRI', startTime: '09:00', endTime: '10:00' },
    ];

    expect(
      isAvailableIn(
        friday,
        istanbul('2026-12-21T00:00', '2026-12-25T23:00'),
        ISTANBUL,
      ),
    ).toBe(true);
    expect(
      isAvailableIn(
        friday,
        istanbul('2026-12-21T00:00', '2026-12-24T23:00'),
        ISTANBUL,
      ),
    ).toBe(false);
  });

  it('accepts any slot when the window is a week or longer', () => {
    expect(
      isAvailableIn(
        MONDAY_EVENING,
        {
          from: new Date('2026-12-22T00:00:00Z'),
          to: new Date('2026-12-29T00:00:00Z'),
        },
        ISTANBUL,
      ),
    ).toBe(true);
  });
});
