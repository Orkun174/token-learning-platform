import {
  dateToTime,
  InMemoryUsersRepository,
  timeToDate,
} from './users.repository';

const identity = { provider: 'github', subject: '1001' } as const;

describe('InMemoryUsersRepository profile (US-02)', () => {
  let repo: InMemoryUsersRepository;
  let userId: string;

  beforeEach(async () => {
    repo = new InMemoryUsersRepository();
    userId = (await repo.createIfAbsent(identity)).user.id;
  });

  it('starts with an empty profile', async () => {
    expect(await repo.findById(userId)).toMatchObject({
      id: userId,
      displayName: '',
      bio: null,
      skills: [],
      interests: [],
      availability: [],
    });
  });

  it('returns undefined for an unknown id', async () => {
    expect(await repo.findById('usr-99')).toBeUndefined();
    expect(await repo.updateProfile('usr-99', { bio: 'x' })).toBeUndefined();
  });

  it('changes only the fields that are given', async () => {
    await repo.updateProfile(userId, {
      displayName: 'Ayşe',
      bio: 'Hello',
      skills: ['Algebra'],
      interests: ['Spanish'],
      availability: [
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      ],
    });

    const updated = await repo.updateProfile(userId, { bio: 'Changed' });

    expect(updated).toMatchObject({
      displayName: 'Ayşe',
      bio: 'Changed',
      skills: ['Algebra'],
      interests: ['Spanish'],
      availability: [
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      ],
    });
  });

  it('replaces the whole availability list, and an empty list clears it', async () => {
    await repo.updateProfile(userId, {
      availability: [
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
        { dayOfWeek: 'TUE', startTime: '10:00', endTime: '11:00' },
      ],
    });
    const replaced = await repo.updateProfile(userId, {
      availability: [
        { dayOfWeek: 'FRI', startTime: '09:00', endTime: '12:00' },
      ],
    });
    expect(replaced?.availability).toEqual([
      { dayOfWeek: 'FRI', startTime: '09:00', endTime: '12:00' },
    ]);

    const cleared = await repo.updateProfile(userId, { availability: [] });
    expect(cleared?.availability).toEqual([]);
  });

  it('keeps the slots in week order, then by start time', async () => {
    const updated = await repo.updateProfile(userId, {
      availability: [
        { dayOfWeek: 'WED', startTime: '09:00', endTime: '10:00' },
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
        { dayOfWeek: 'MON', startTime: '08:00', endTime: '09:00' },
      ],
    });

    expect(
      updated?.availability.map((s) => `${s.dayOfWeek} ${s.startTime}`),
    ).toEqual(['MON 08:00', 'MON 18:00', 'WED 09:00']);
  });

  it('is found by identity with the saved profile, and returns copies', async () => {
    await repo.updateProfile(userId, { skills: ['Algebra'] });

    const found = await repo.findByIdentity(identity);
    found?.skills.push('Changed outside');

    expect((await repo.findById(userId))?.skills).toEqual(['Algebra']);
    expect((await repo.createIfAbsent(identity)).created).toBe(false);
  });
});

describe('time helpers of the PostgreSQL repository', () => {
  it('converts "HH:MM" to a Date on 1970-01-01 (UTC) and back', () => {
    expect(timeToDate('18:30').toISOString()).toBe('1970-01-01T18:30:00.000Z');
    expect(dateToTime(timeToDate('00:00'))).toBe('00:00');
    expect(dateToTime(timeToDate('23:59'))).toBe('23:59');
  });
});
