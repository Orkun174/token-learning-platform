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

  it('suggests 10 (5-15) when there are no listings', () => {
    expect(controller.getPriceSuggestion('Python', 'BEGINNER')).toEqual({
      subject: 'Python',
      level: 'BEGINNER',
      suggestedPrice: 10,
      minPrice: 5,
      maxPrice: 15,
    });
  });

  it('uses the average of listings with the same subject and level', () => {
    const base = { educatorId: 'u1', durationMinutes: 60 };
    service.registerLesson({
      ...base,
      subject: 'Python',
      level: 'BEGINNER',
      price: 12,
    });
    service.registerLesson({
      ...base,
      subject: 'python',
      level: 'BEGINNER',
      price: 16,
    });
    service.registerLesson({
      ...base,
      subject: 'Python',
      level: 'ADVANCED',
      price: 40,
    });

    const result = controller.getPriceSuggestion(' Python ', 'BEGINNER');

    expect(result.suggestedPrice).toBe(14);
  });

  it('rejects a missing subject', () => {
    expect(() => controller.getPriceSuggestion(undefined, 'BEGINNER')).toThrow(
      ProblemException,
    );
  });

  it('rejects a missing or unknown level', () => {
    expect(() => controller.getPriceSuggestion('Python')).toThrow(
      ProblemException,
    );
    expect(() => controller.getPriceSuggestion('Python', 'EXPERT')).toThrow(
      ProblemException,
    );
  });
});
