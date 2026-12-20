import { HttpStatus } from '@nestjs/common';
import {
  DAYS_OF_WEEK,
  type AvailabilitySlot,
  type DayOfWeek,
  type ProfileChanges,
} from '../auth/users.repository';
import { ProblemException } from '../common/problem.exception';

export const MAX_DISPLAY_NAME_LENGTH = 80;
export const MAX_BIO_LENGTH = 500;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 50;
export const MAX_AVAILABILITY_SLOTS = 30;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function invalid(detail: string): ProblemException {
  return new ProblemException(
    HttpStatus.BAD_REQUEST,
    'Invalid request',
    'VALIDATION_ERROR',
    detail,
  );
}

function parseDisplayName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 1 || name.length > MAX_DISPLAY_NAME_LENGTH) {
    throw invalid(
      `displayName must be from 1 to ${MAX_DISPLAY_NAME_LENGTH} characters`,
    );
  }
  return name;
}

function parseBio(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length > MAX_BIO_LENGTH) {
    throw invalid(`bio must be a text of at most ${MAX_BIO_LENGTH} characters`);
  }
  return value.trim();
}

/** Trims every tag and drops repeats, ignoring upper and lower case. */
function parseTags(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || value.length > MAX_TAGS) {
    throw invalid(`${name} must be a list of at most ${MAX_TAGS} items`);
  }
  const tags = new Map<string, string>();
  for (const item of value as unknown[]) {
    const tag = typeof item === 'string' ? item.trim() : '';
    if (tag.length < 1 || tag.length > MAX_TAG_LENGTH) {
      throw invalid(
        `each item of ${name} must be from 1 to ${MAX_TAG_LENGTH} characters`,
      );
    }
    const key = tag.toLowerCase();
    if (!tags.has(key)) {
      tags.set(key, tag);
    }
  }
  return [...tags.values()];
}

function parseTime(value: unknown, name: string): string {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) {
    throw invalid(`${name} must be a time as HH:MM`);
  }
  return value;
}

function parseSlot(item: unknown): AvailabilitySlot {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    throw invalid('each availability item must be an object');
  }
  const { dayOfWeek, startTime, endTime } = item as Record<string, unknown>;
  if (!DAYS_OF_WEEK.includes(dayOfWeek as DayOfWeek)) {
    throw invalid('dayOfWeek must be MON, TUE, WED, THU, FRI, SAT or SUN');
  }
  const start = parseTime(startTime, 'startTime');
  const end = parseTime(endTime, 'endTime');
  // "HH:MM" strings of the same length compare in clock order.
  if (end <= start) {
    throw new ProblemException(
      HttpStatus.BAD_REQUEST,
      'Invalid availability range',
      'INVALID_AVAILABILITY_RANGE',
      'endTime must be later than startTime.',
    );
  }
  return { dayOfWeek: dayOfWeek as DayOfWeek, startTime: start, endTime: end };
}

function parseAvailability(value: unknown): AvailabilitySlot[] {
  if (!Array.isArray(value) || value.length > MAX_AVAILABILITY_SLOTS) {
    throw invalid(
      `availability must be a list of at most ${MAX_AVAILABILITY_SLOTS} items`,
    );
  }
  return (value as unknown[]).map(parseSlot);
}

/**
 * Checks the body of PATCH /users/me (US-02, T-35). Only the fields that are
 * sent are returned, and at least one must be sent (`minProperties: 1`).
 */
export function parseProfileUpdate(body: unknown): ProfileChanges {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw invalid('the body must be a JSON object');
  }
  const input = body as Record<string, unknown>;
  const changes: ProfileChanges = {};
  if (input.displayName !== undefined) {
    changes.displayName = parseDisplayName(input.displayName);
  }
  if (input.bio !== undefined) {
    changes.bio = parseBio(input.bio);
  }
  if (input.skills !== undefined) {
    changes.skills = parseTags(input.skills, 'skills');
  }
  if (input.interests !== undefined) {
    changes.interests = parseTags(input.interests, 'interests');
  }
  if (input.availability !== undefined) {
    changes.availability = parseAvailability(input.availability);
  }
  if (Object.keys(changes).length === 0) {
    throw invalid(
      'send at least one of displayName, bio, skills, interests or availability',
    );
  }
  return changes;
}
