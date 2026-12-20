import { HttpStatus } from '@nestjs/common';
import { InMemoryUsersRepository } from '../auth/users.repository';
import { ProblemException } from '../common/problem.exception';
import type { RatingsSummaryService } from '../ratings/ratings-summary.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

const identity = { provider: 'github', subject: '1001' } as const;

describe('Users profile (US-02, #126)', () => {
  let repo: InMemoryUsersRepository;
  let ratings: { getUserRatingSummary: jest.Mock };
  let controller: UsersController;
  let user: { userId: string; role: 'USER' };

  beforeEach(async () => {
    repo = new InMemoryUsersRepository();
    ratings = {
      getUserRatingSummary: jest.fn().mockResolvedValue({
        userId: 'x',
        ratingAverage: 4.5,
        ratingCount: 2,
      }),
    };
    controller = new UsersController(
      new UsersService(repo, ratings as unknown as RatingsSummaryService),
    );
    const created = await repo.createIfAbsent(identity);
    user = { userId: created.user.id, role: 'USER' };
  });

  async function problemOf(promise: Promise<unknown>) {
    const error: unknown = await promise.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ProblemException);
    return (error as ProblemException).problem;
  }

  it('returns an empty profile for a new user, with the rating summary', async () => {
    expect(await controller.getMyProfile(user)).toEqual({
      userId: user.userId,
      displayName: '',
      skills: [],
      interests: [],
      availability: [],
      ratingAverage: 4.5,
      ratingCount: 2,
      role: 'USER',
    });
  });

  it('saves the changes and returns the new profile', async () => {
    const profile = await controller.updateMyProfile(user, {
      displayName: ' Ayşe K. ',
      bio: 'I teach algebra',
      skills: ['Linear Algebra'],
      interests: ['Spanish'],
      availability: [
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      ],
    });

    expect(profile).toMatchObject({
      displayName: 'Ayşe K.',
      bio: 'I teach algebra',
      skills: ['Linear Algebra'],
      interests: ['Spanish'],
      availability: [
        { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      ],
    });
    expect(await controller.getMyProfile(user)).toEqual(profile);
  });

  it('keeps the fields that are not sent', async () => {
    await controller.updateMyProfile(user, { skills: ['Algebra'] });

    const profile = await controller.updateMyProfile(user, { bio: 'Hi' });

    expect(profile.skills).toEqual(['Algebra']);
    expect(profile.bio).toBe('Hi');
  });

  it('rejects an invalid availability range with 400 and saves nothing', async () => {
    const problem = await problemOf(
      controller.updateMyProfile(user, {
        bio: 'Should not be saved',
        availability: [
          { dayOfWeek: 'MON', startTime: '20:00', endTime: '18:00' },
        ],
      }),
    );

    expect(problem).toMatchObject({
      status: HttpStatus.BAD_REQUEST,
      code: 'INVALID_AVAILABILITY_RANGE',
    });
    expect((await controller.getMyProfile(user)).bio).toBeUndefined();
  });

  it('rejects an empty body with 400 VALIDATION_ERROR', async () => {
    expect(
      await problemOf(
        Promise.resolve().then(() => controller.updateMyProfile(user)),
      ),
    ).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('answers 404 USER_NOT_FOUND when the signed-in user does not exist', async () => {
    const ghost = { userId: 'usr-404', role: 'USER' as const };

    expect(await problemOf(controller.getMyProfile(ghost))).toMatchObject({
      status: HttpStatus.NOT_FOUND,
      code: 'USER_NOT_FOUND',
    });
    expect(
      await problemOf(controller.updateMyProfile(ghost, { bio: 'x' })),
    ).toMatchObject({ status: HttpStatus.NOT_FOUND, code: 'USER_NOT_FOUND' });
  });
});
