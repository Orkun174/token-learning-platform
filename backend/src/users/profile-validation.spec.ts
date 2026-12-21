import { ProblemException } from '../common/problem.exception';
import {
  MAX_AVAILABILITY_SLOTS,
  MAX_BIO_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_TAGS,
  MAX_TAG_LENGTH,
  parseProfileUpdate,
} from './profile-validation';

function problemOf(fn: () => unknown): ProblemException['problem'] {
  try {
    fn();
  } catch (error) {
    if (error instanceof ProblemException) {
      return error.problem;
    }
    throw error;
  }
  throw new Error('expected a ProblemException');
}

describe('parseProfileUpdate (US-02, T-35)', () => {
  it('returns only the fields that were sent, trimmed', () => {
    expect(
      parseProfileUpdate({ displayName: '  Ayşe K.  ', bio: ' Hello ' }),
    ).toEqual({ displayName: 'Ayşe K.', bio: 'Hello' });
  });

  it('accepts an empty bio, to clear it', () => {
    expect(parseProfileUpdate({ bio: '   ' })).toEqual({ bio: '' });
  });

  it('trims skills and interests and drops repeats', () => {
    expect(
      parseProfileUpdate({
        skills: [' Algebra ', 'algebra', 'Spanish'],
        interests: ['Piano', 'PIANO'],
      }),
    ).toEqual({ skills: ['Algebra', 'Spanish'], interests: ['Piano'] });
  });

  it('accepts a valid availability list, and an empty one to clear it', () => {
    const availability = [
      { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      { dayOfWeek: 'SUN', startTime: '00:00', endTime: '23:59' },
    ];
    expect(parseProfileUpdate({ availability })).toEqual({ availability });
    expect(parseProfileUpdate({ availability: [] })).toEqual({
      availability: [],
    });
  });

  it.each([undefined, null, 'text', 5, [], {}, { unknown: 1 }])(
    'rejects %p because no profile field is sent',
    (body) => {
      expect(problemOf(() => parseProfileUpdate(body))).toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    },
  );

  it.each([
    ['displayName', ''],
    ['displayName', '   '],
    ['displayName', 'x'.repeat(MAX_DISPLAY_NAME_LENGTH + 1)],
    ['displayName', 7],
    ['bio', 'x'.repeat(MAX_BIO_LENGTH + 1)],
    ['bio', 7],
    ['skills', 'Algebra'],
    ['skills', ['']],
    ['skills', [1]],
    ['skills', ['x'.repeat(MAX_TAG_LENGTH + 1)]],
    ['skills', Array.from({ length: MAX_TAGS + 1 }, (_, i) => `s${i}`)],
    ['interests', null],
    ['availability', 'MON'],
    ['availability', ['MON']],
    ['availability', [null]],
    [
      'availability',
      Array.from({ length: MAX_AVAILABILITY_SLOTS + 1 }, () => ({
        dayOfWeek: 'MON',
        startTime: '08:00',
        endTime: '09:00',
      })),
    ],
  ])('rejects %s = %p with 400 VALIDATION_ERROR', (field, value) => {
    expect(
      problemOf(() => parseProfileUpdate({ [field]: value })),
    ).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it.each([
    { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '09:00' },
    { dayOfWeek: 'MON', startTime: '8:00', endTime: '09:00' },
    { dayOfWeek: 'MON', startTime: '08:00', endTime: '24:00' },
    { dayOfWeek: 'MON', startTime: '08:60', endTime: '09:00' },
    { dayOfWeek: 'MON', startTime: '08:00' },
    { dayOfWeek: 'MON', startTime: 800, endTime: 900 },
  ])('rejects the malformed slot %p with VALIDATION_ERROR', (slot) => {
    expect(
      problemOf(() => parseProfileUpdate({ availability: [slot] })),
    ).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it.each([
    ['18:00', '18:00'],
    ['20:00', '18:00'],
    ['09:30', '09:29'],
  ])(
    'rejects a range from %s to %s with INVALID_AVAILABILITY_RANGE',
    (startTime, endTime) => {
      expect(
        problemOf(() =>
          parseProfileUpdate({
            availability: [{ dayOfWeek: 'TUE', startTime, endTime }],
          }),
        ),
      ).toEqual({
        title: 'Invalid availability range',
        status: 400,
        code: 'INVALID_AVAILABILITY_RANGE',
        detail: 'endTime must be later than startTime.',
      });
    },
  );
});
