import { DAYS_OF_WEEK, type AvailabilitySlot } from '../users/users.repository';

/** Weekly availability is written as a wall clock, so the platform has one zone. */
export const DEFAULT_AVAILABILITY_TIME_ZONE = 'Europe/Istanbul';

const DAY_MS = 24 * 60 * 60 * 1000;
/** With only one end given, the search looks at one week from it (the pattern repeats weekly). */
export const OPEN_ENDED_WINDOW_DAYS = 7;

export interface SearchWindow {
  from: Date;
  to: Date;
}

/**
 * The time zone of `AVAILABILITY_TIME_ZONE`, or Europe/Istanbul when the
 * variable is empty or not a zone that this Node.js knows.
 */
export function availabilityTimeZone(
  configured: string | undefined = process.env.AVAILABILITY_TIME_ZONE,
): string {
  const zone = configured?.trim();
  if (!zone) {
    return DEFAULT_AVAILABILITY_TIME_ZONE;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return DEFAULT_AVAILABILITY_TIME_ZONE;
  }
}

/**
 * The time range a search asks for: `from` and `to` as given, or one week
 * from `from` / one week up to `to` when only one end is given.
 */
export function searchWindow(from?: Date, to?: Date): SearchWindow | undefined {
  if (from && to) {
    return { from, to };
  }
  if (from) {
    return {
      from,
      to: new Date(from.getTime() + OPEN_ENDED_WINDOW_DAYS * DAY_MS),
    };
  }
  if (to) {
    return {
      from: new Date(to.getTime() - OPEN_ENDED_WINDOW_DAYS * DAY_MS),
      to,
    };
  }
  return undefined;
}

/** The wall clock of `instant` in `timeZone`, as a Date in UTC (a "pseudo-UTC" date). */
function wallClock(instant: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(instant);
  const part = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value);
  return new Date(
    Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
    ),
  );
}

function startOfDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes) * 60 * 1000;
}

/**
 * True when one of the weekly slots overlaps the window (US-08, TC-18).
 * A slot that only touches the window's end or start does not count.
 */
export function isAvailableIn(
  slots: AvailabilitySlot[],
  window: SearchWindow,
  timeZone: string,
): boolean {
  if (slots.length === 0) {
    return false;
  }
  const from = wallClock(window.from, timeZone).getTime();
  // A search for one exact time still looks at that minute.
  const to = Math.max(wallClock(window.to, timeZone).getTime(), from + 60_000);
  if (to - from >= OPEN_ENDED_WINDOW_DAYS * DAY_MS) {
    return true; // The window holds every weekday, so any slot occurs in it.
  }
  for (let day = startOfDay(new Date(from)); day <= to; day += DAY_MS) {
    const dayName = DAYS_OF_WEEK[(new Date(day).getUTCDay() + 6) % 7];
    for (const slot of slots) {
      if (slot.dayOfWeek !== dayName) {
        continue;
      }
      const slotStart = day + minutesOf(slot.startTime);
      const slotEnd = day + minutesOf(slot.endTime);
      if (slotStart < to && slotEnd > from) {
        return true;
      }
    }
  }
  return false;
}
