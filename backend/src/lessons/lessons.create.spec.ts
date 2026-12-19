import { ProblemException } from '../common/problem.exception';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

const user = { userId: 'edu-1' } as Parameters<
  LessonsController['createLesson']
>[0];

const lesson = {
  subject: 'Python',
  level: 'BEGINNER',
  durationMinutes: 60,
  price: 10,
};

describe('LessonsController create listing', () => {
  let service: LessonsService;
  let controller: LessonsController;

  beforeEach(() => {
    service = new LessonsService();
    controller = new LessonsController(service);
  });

  const codeOf = async (
    body?: Record<string, unknown>,
  ): Promise<string | undefined> => {
    try {
      await controller.createLesson(user, body);
    } catch (error) {
      return (error as ProblemException).problem.code;
    }
    return undefined;
  };

  it('creates a listing with the suggested price and indicator', async () => {
    const created = await controller.createLesson(user, lesson);

    expect(created).toMatchObject({
      educatorId: 'edu-1',
      price: 10,
      suggestedPrice: 10,
      priceIndicator: 'AROUND_AVERAGE',
    });
    expect(await service.findById(created.id)).toBeDefined();
  });

  it('accepts the limits of the range', async () => {
    expect(await codeOf({ ...lesson, price: 5 })).toBeUndefined();
    expect(
      await codeOf({ ...lesson, subject: 'Java', price: 15 }),
    ).toBeUndefined();
  });

  it('rejects a price outside the range', async () => {
    expect(await codeOf({ ...lesson, price: 4 })).toBe('PRICE_OUT_OF_RANGE');
    expect(await codeOf({ ...lesson, price: 16 })).toBe('PRICE_OUT_OF_RANGE');
  });

  it('ignores inactive listings when suggesting a price', async () => {
    await service.registerLesson({
      educatorId: 'edu-2',
      subject: 'Python',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 30,
      active: false,
    });

    expect(
      (await service.getPriceSuggestion('Python', 'BEGINNER')).suggestedPrice,
    ).toBe(10);
  });

  it.each([
    ['subject', ' '],
    ['level', 'EXPERT'],
    ['durationMinutes', 10],
    ['price', 10.5],
    ['description', 3],
  ])('rejects an invalid %s', async (field, value) => {
    expect(await codeOf({ ...lesson, [field]: value })).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('rejects a missing body', async () => {
    expect(await codeOf()).toBe('VALIDATION_ERROR');
  });
});
