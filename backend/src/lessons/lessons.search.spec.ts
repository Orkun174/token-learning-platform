import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';
import { InMemoryRatingsRepository } from '../ratings/ratings.repository';
import { InMemoryUsersRepository } from '../users/users.repository';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

describe('LessonsController search (US-08)', () => {
  let service: LessonsService;
  let controller: LessonsController;

  const add = (
    subject: string,
    price: number,
    level: 'BEGINNER' | 'ADVANCED' = 'BEGINNER',
    active = true,
  ) =>
    service.registerLesson({
      educatorId: 'edu-1',
      subject,
      level,
      durationMinutes: 60,
      price,
      active,
    });

  beforeEach(async () => {
    service = new LessonsService();
    controller = new LessonsController(service);
    await add('Python', 8);
    await add('Python', 10);
    await add('Python', 12);
    await add('Python', 30, 'ADVANCED');
    await add('Java', 10);
    await add('Python', 5, 'BEGINNER', false);
  });

  it('returns every active listing without filters', async () => {
    expect(await controller.searchLessons()).toHaveLength(5);
  });

  it('shows whether each price is below, around or above average', async () => {
    const result = await controller.searchLessons({
      subject: 'python',
      level: 'BEGINNER',
    });

    expect(result.map((lesson) => lesson.priceIndicator)).toEqual([
      'BELOW_AVERAGE',
      'AROUND_AVERAGE',
      'ABOVE_AVERAGE',
    ]);
  });

  it('filters by maximum price', async () => {
    const result = await controller.searchLessons({
      subject: 'Python',
      maxPrice: '10',
    });

    expect(result.map((lesson) => lesson.price)).toEqual([8, 10]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await controller.searchLessons({ subject: 'History' })).toEqual([]);
    expect(await controller.searchLessons({ minRating: '4' })).toEqual([]);
  });

  it('accepts valid dates; educators without availability are then not found (#199)', async () => {
    const query = { from: '2026-12-20T10:00:00Z', to: '', minRating: '0' };

    expect(await controller.searchLessons(query)).toEqual([]);
  });

  it.each([
    ['from', 'tomorrow'],
    ['to', '2026-13-45T10:00:00Z'],
    ['level', 'EXPERT'],
    ['maxPrice', '0'],
    ['maxPrice', 'cheap'],
    ['minRating', '6'],
    ['subject', ['a', 'b']],
  ])('rejects an invalid %s', async (name, value) => {
    await expect(controller.searchLessons({ [name]: value })).rejects.toThrow(
      ProblemException,
    );
  });

  it('includes educatorRating and filters by minRating once ratings exist (US-17 / #122)', async () => {
    const ratingsRepo = new InMemoryRatingsRepository();
    const ratedService = new LessonsService(
      new RatingsSummaryService(ratingsRepo),
    );
    const ratedController = new LessonsController(ratedService);

    await ratedService.registerLesson({
      educatorId: 'edu-top',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    await ratedService.registerLesson({
      educatorId: 'edu-mid',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    await ratedService.registerLesson({
      educatorId: 'edu-unrated',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });

    await ratingsRepo.saveIfAbsent({
      bookingId: 'bkg-1',
      raterId: 'p-1',
      rateeId: 'edu-top',
      score: 5,
    });
    await ratingsRepo.saveIfAbsent({
      bookingId: 'bkg-2',
      raterId: 'p-2',
      rateeId: 'edu-mid',
      score: 3,
    });

    const minFour = await ratedController.searchLessons({ minRating: '4' });
    expect(minFour).toHaveLength(1);
    expect(minFour[0]).toMatchObject({
      educatorId: 'edu-top',
      educatorRating: 5,
    });

    const minThree = await ratedController.searchLessons({ minRating: '3' });
    expect(minThree.map((l) => l.educatorId)).toEqual(['edu-top', 'edu-mid']);
    expect(minThree.map((l) => l.educatorRating)).toEqual([5, 3]);

    const all = await ratedController.searchLessons();
    expect(
      all.find((l) => l.educatorId === 'edu-unrated')?.educatorRating,
    ).toBeUndefined();
  });

  it('includes educatorName when the educator has a displayName and omits it when empty', async () => {
    const usersRepo = new InMemoryUsersRepository();
    const { user: named } = await usersRepo.createIfAbsent({
      provider: 'github',
      subject: 'named-edu',
    });
    await usersRepo.updateProfile(named.id, { displayName: 'Ayşe Kaya' });
    const { user: unnamed } = await usersRepo.createIfAbsent({
      provider: 'github',
      subject: 'unnamed-edu',
    });

    const namedService = new LessonsService(undefined, undefined, usersRepo);
    const created = await namedService.createListing(named.id, {
      subject: 'Physics',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    expect(created.educatorName).toBe('Ayşe Kaya');

    await namedService.createListing(unnamed.id, {
      subject: 'Physics',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });

    const results = await namedService.searchListings({ subject: 'Physics' });
    expect(results.find((l) => l.educatorId === named.id)?.educatorName).toBe(
      'Ayşe Kaya',
    );
    expect(
      results.find((l) => l.educatorId === unnamed.id)?.educatorName,
    ).toBeUndefined();
  });
});
