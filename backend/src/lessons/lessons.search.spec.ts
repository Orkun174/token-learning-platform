import { ProblemException } from '../common/problem.exception';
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
});
