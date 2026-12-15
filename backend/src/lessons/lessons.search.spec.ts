import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';
import { InMemoryRatingsRepository } from '../ratings/ratings.repository';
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

  beforeEach(() => {
    service = new LessonsService();
    controller = new LessonsController(service);
    add('Python', 8);
    add('Python', 10);
    add('Python', 12);
    add('Python', 30, 'ADVANCED');
    add('Java', 10);
    add('Python', 5, 'BEGINNER', false);
  });

  it('returns every active listing without filters', () => {
    expect(controller.searchLessons()).toHaveLength(5);
  });

  it('shows whether each price is below, around or above average', () => {
    const result = controller.searchLessons({
      subject: 'python',
      level: 'BEGINNER',
    });

    expect(result.map((lesson) => lesson.priceIndicator)).toEqual([
      'BELOW_AVERAGE',
      'AROUND_AVERAGE',
      'ABOVE_AVERAGE',
    ]);
  });

  it('filters by maximum price', () => {
    const result = controller.searchLessons({
      subject: 'Python',
      maxPrice: '10',
    });

    expect(result.map((lesson) => lesson.price)).toEqual([8, 10]);
  });

  it('returns an empty list when nothing matches', () => {
    expect(controller.searchLessons({ subject: 'History' })).toEqual([]);
    expect(controller.searchLessons({ minRating: '4' })).toEqual([]);
  });

  it('accepts valid dates', () => {
    const query = { from: '2026-12-20T10:00:00Z', to: '', minRating: '0' };

    expect(controller.searchLessons(query)).toHaveLength(5);
  });

  it.each([
    ['from', 'tomorrow'],
    ['to', '2026-13-45T10:00:00Z'],
    ['level', 'EXPERT'],
    ['maxPrice', '0'],
    ['maxPrice', 'cheap'],
    ['minRating', '6'],
    ['subject', ['a', 'b']],
  ])('rejects an invalid %s', (name, value) => {
    expect(() => controller.searchLessons({ [name]: value })).toThrow(
      ProblemException,
    );
  });

  it('includes educatorRating and filters by minRating once ratings exist (US-17 / #122)', () => {
    const ratingsRepo = new InMemoryRatingsRepository();
    const ratedService = new LessonsService(
      new RatingsSummaryService(ratingsRepo),
    );
    const ratedController = new LessonsController(ratedService);

    ratedService.registerLesson({
      educatorId: 'edu-top',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    ratedService.registerLesson({
      educatorId: 'edu-mid',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    ratedService.registerLesson({
      educatorId: 'edu-unrated',
      subject: 'Calculus',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });

    ratingsRepo.save({
      bookingId: 'bkg-1',
      raterId: 'p-1',
      rateeId: 'edu-top',
      score: 5,
    });
    ratingsRepo.save({
      bookingId: 'bkg-2',
      raterId: 'p-2',
      rateeId: 'edu-mid',
      score: 3,
    });

    const minFour = ratedController.searchLessons({ minRating: '4' });
    expect(minFour).toHaveLength(1);
    expect(minFour[0]).toMatchObject({
      educatorId: 'edu-top',
      educatorRating: 5,
    });

    const minThree = ratedController.searchLessons({ minRating: '3' });
    expect(minThree.map((l) => l.educatorId)).toEqual(['edu-top', 'edu-mid']);
    expect(minThree.map((l) => l.educatorRating)).toEqual([5, 3]);

    const all = ratedController.searchLessons();
    expect(
      all.find((l) => l.educatorId === 'edu-unrated')?.educatorRating,
    ).toBeUndefined();
  });
});
