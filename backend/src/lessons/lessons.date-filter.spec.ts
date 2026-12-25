import { InMemoryUsersRepository } from '../users/users.repository';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

/** TC-18 to TC-20 for the time filter of the lesson search (US-08, #199). */
describe('LessonsController search by date (US-08, #199)', () => {
  let users: InMemoryUsersRepository;
  let service: LessonsService;
  let controller: LessonsController;
  let mondayEducator: string;
  let tuesdayEducator: string;
  let noAvailabilityEducator: string;

  async function educator(
    subject: string,
    availability: Array<{
      dayOfWeek: 'MON' | 'TUE';
      startTime: string;
      endTime: string;
    }>,
  ): Promise<string> {
    const { user } = await users.createIfAbsent({
      provider: 'github',
      subject: `${subject}-${availability.length}-${Math.random()}`,
    });
    await users.updateProfile(user.id, { availability });
    await service.registerLesson({
      educatorId: user.id,
      subject,
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    return user.id;
  }

  beforeEach(async () => {
    users = new InMemoryUsersRepository();
    service = new LessonsService(undefined, undefined, users);
    controller = new LessonsController(service);
    // 21 December 2026 is a Monday. The platform zone is Europe/Istanbul (UTC+3).
    mondayEducator = await educator('Python', [
      { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
    ]);
    tuesdayEducator = await educator('Python', [
      { dayOfWeek: 'TUE', startTime: '10:00', endTime: '12:00' },
    ]);
    noAvailabilityEducator = await educator('Python', []);
  });

  const educators = async (query: Record<string, unknown>) =>
    (await controller.searchLessons(query)).map((l) => l.educatorId);

  it('returns every listing when no date is given, also without availability (TC-18)', async () => {
    expect(await educators({ subject: 'Python' })).toEqual([
      mondayEducator,
      tuesdayEducator,
      noAvailabilityEducator,
    ]);
  });

  it('keeps only educators who are available in the asked range (TC-18)', async () => {
    expect(
      await educators({
        from: '2026-12-21T15:30:00Z', // Monday 18:30 in Istanbul
        to: '2026-12-21T16:30:00Z', // Monday 19:30
      }),
    ).toEqual([mondayEducator]);
    expect(
      await educators({
        from: '2026-12-22T07:00:00Z', // Tuesday 10:00
        to: '2026-12-22T08:00:00Z', // Tuesday 11:00
      }),
    ).toEqual([tuesdayEducator]);
  });

  it('hides an educator without any availability from every date search', async () => {
    const found = await educators({
      from: '2026-12-21T00:00:00Z',
      to: '2026-12-28T00:00:00Z',
    });

    expect(found).toEqual([mondayEducator, tuesdayEducator]);
    expect(found).not.toContain(noAvailabilityEducator);
  });

  it('returns an empty list when nobody is available then (TC-19)', async () => {
    expect(
      await educators({
        from: '2026-12-23T07:00:00Z', // Wednesday
        to: '2026-12-23T08:00:00Z',
      }),
    ).toEqual([]);
  });

  it('looks one week ahead when only from is given, and one week back for to', async () => {
    expect(await educators({ from: '2026-12-21T17:00:00Z' })).toEqual([
      mondayEducator,
      tuesdayEducator,
    ]);
    expect(await educators({ to: '2026-12-22T08:00:00Z' })).toEqual([
      mondayEducator,
      tuesdayEducator,
    ]);
  });

  it('combines the date filter with the other filters', async () => {
    expect(
      await educators({
        subject: 'Java',
        from: '2026-12-21T15:30:00Z',
        to: '2026-12-21T16:30:00Z',
      }),
    ).toEqual([]);
  });

  it('rejects from later than to with 400 VALIDATION_ERROR (TC-20)', async () => {
    await expect(
      controller.searchLessons({
        from: '2026-12-22T10:00:00Z',
        to: '2026-12-21T10:00:00Z',
      }),
    ).rejects.toMatchObject({
      problem: { status: 400, code: 'VALIDATION_ERROR' },
    });
  });
});
