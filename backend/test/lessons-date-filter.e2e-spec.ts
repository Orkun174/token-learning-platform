import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { LessonsService } from '../src/lessons/lessons.service';
import { resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
}

describe('Lesson search by date (e2e, US-08 / #199, TC-18 to TC-20)', () => {
  let app: INestApplication<App>;
  let lessonsService: LessonsService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = configureApp(moduleFixture.createNestApplication());
    lessonsService = moduleFixture.get(LessonsService);
    await app.init();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function signIn(token: string): Promise<SessionBody> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token })
      .expect(200);
    return res.body as SessionBody;
  }

  /** An educator with one lesson and, optionally, a weekly slot saved through the API. */
  async function educator(
    token: string,
    slot?: { dayOfWeek: string; startTime: string; endTime: string },
  ): Promise<SessionBody> {
    const session = await signIn(token);
    if (slot) {
      await request(app.getHttpServer())
        .patch('/api/users/me')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .send({ availability: [slot] })
        .expect(200);
    }
    await lessonsService.registerLesson({
      educatorId: session.userId,
      subject: 'Statistics',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 10,
    });
    return session;
  }

  async function search(
    accessToken: string,
    query: Record<string, string>,
  ): Promise<string[]> {
    const res = await request(app.getHttpServer())
      .get('/api/lessons')
      .query({ subject: 'Statistics', ...query })
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    return (res.body as Array<{ educatorId: string }>).map((l) => l.educatorId);
  }

  it('finds only educators who are available in the asked time (TC-18, TC-19)', async () => {
    const monday = await educator('gho_date_monday', {
      dayOfWeek: 'MON',
      startTime: '18:00',
      endTime: '20:00',
    });
    const tuesday = await educator('gho_date_tuesday', {
      dayOfWeek: 'TUE',
      startTime: '10:00',
      endTime: '12:00',
    });
    const none = await educator('gho_date_none');
    const pupil = await signIn('gho_date_pupil');

    // Without a date every listing is found.
    expect(await search(pupil.accessToken, {})).toEqual(
      expect.arrayContaining([monday.userId, tuesday.userId, none.userId]),
    );
    // Monday 18:30 to 19:30 in Istanbul (UTC+3), 21 December 2026.
    expect(
      await search(pupil.accessToken, {
        from: '2026-12-21T15:30:00Z',
        to: '2026-12-21T16:30:00Z',
      }),
    ).toEqual([monday.userId]);
    // Tuesday 10:00 to 11:00.
    expect(
      await search(pupil.accessToken, {
        from: '2026-12-22T07:00:00Z',
        to: '2026-12-22T08:00:00Z',
      }),
    ).toEqual([tuesday.userId]);
    // Wednesday: nobody (TC-19).
    expect(
      await search(pupil.accessToken, {
        from: '2026-12-23T07:00:00Z',
        to: '2026-12-23T08:00:00Z',
      }),
    ).toEqual([]);
  });

  it('follows a changed availability', async () => {
    const teacher = await educator('gho_date_change', {
      dayOfWeek: 'MON',
      startTime: '18:00',
      endTime: '20:00',
    });
    const monday = {
      from: '2026-12-21T15:30:00Z',
      to: '2026-12-21T16:30:00Z',
    };
    expect(await search(teacher.accessToken, monday)).toEqual([teacher.userId]);

    await request(app.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${teacher.accessToken}`)
      .send({
        availability: [
          { dayOfWeek: 'FRI', startTime: '09:00', endTime: '10:00' },
        ],
      })
      .expect(200);

    expect(await search(teacher.accessToken, monday)).toEqual([]);
  });

  it('answers 400 for a date that is invalid or a range that is reversed (TC-20)', async () => {
    const pupil = await signIn('gho_date_invalid');
    const auth = { Authorization: `Bearer ${pupil.accessToken}` };

    for (const query of [
      { from: 'tomorrow' },
      { to: '2026-13-45T10:00:00Z' },
      { from: '2026-12-22T10:00:00Z', to: '2026-12-21T10:00:00Z' },
    ]) {
      const res = await request(app.getHttpServer())
        .get('/api/lessons')
        .query(query)
        .set(auth)
        .expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });
});
