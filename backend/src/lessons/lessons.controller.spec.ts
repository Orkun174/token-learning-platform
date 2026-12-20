import { ProblemException } from '../common/problem.exception';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

describe('LessonsController price suggestion', () => {
  let service: LessonsService;
  let controller: LessonsController;

  beforeEach(() => {
    service = new LessonsService();
    controller = new LessonsController(service);
  });

  it('suggests 10 (5-15) when there are no listings', async () => {
    expect(await controller.getPriceSuggestion('Python', 'BEGINNER')).toEqual({
      subject: 'Python',
      level: 'BEGINNER',
      suggestedPrice: 10,
      minPrice: 5,
      maxPrice: 15,
    });
  });

  it('uses the average of listings with the same subject and level', async () => {
    const base = { educatorId: 'u1', durationMinutes: 60 };
    await service.registerLesson({
      ...base,
      subject: 'Python',
      level: 'BEGINNER',
      price: 12,
    });
    await service.registerLesson({
      ...base,
      subject: 'python',
      level: 'BEGINNER',
      price: 16,
    });
    await service.registerLesson({
      ...base,
      subject: 'Python',
      level: 'ADVANCED',
      price: 40,
    });

    const result = await controller.getPriceSuggestion(' Python ', 'BEGINNER');

    expect(result.suggestedPrice).toBe(14);
  });

  it('rejects a missing subject', async () => {
    await expect(
      controller.getPriceSuggestion(undefined, 'BEGINNER'),
    ).rejects.toThrow(ProblemException);
  });

  it('rejects a missing or unknown level', async () => {
    await expect(controller.getPriceSuggestion('Python')).rejects.toThrow(
      ProblemException,
    );
    await expect(
      controller.getPriceSuggestion('Python', 'EXPERT'),
    ).rejects.toThrow(ProblemException);
  });
});
