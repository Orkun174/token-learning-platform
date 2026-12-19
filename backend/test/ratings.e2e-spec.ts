import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { BookingsService } from '../src/bookings/bookings.service';
import { LessonsService } from '../src/lessons/lessons.service';
import { resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
}

describe('Ratings API (e2e, US-17 / #122)', () => {
  let app: INestApplication<App>;
  let lessonsService: LessonsService;
  let bookingsService: BookingsService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = configureApp(moduleFixture.createNestApplication());
    lessonsService = moduleFixture.get(LessonsService);
    bookingsService = moduleFixture.get(BookingsService);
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

  it('enforces auth, completed status, score range, participants, and one rating per user', async () => {
    const educator = await signIn('gho_edu_ratings');
    const pupil = await signIn('gho_pupil_ratings');
    const outsider = await signIn('gho_outsider_ratings');

    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Operating Systems',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });

    const created = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ lessonId: lesson.id, startsAt: '2099-12-20T10:00:00.000Z' })
      .expect(201);
    const bookingId = (created.body as { id: string }).id;

    // Unauthenticated
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .send({ score: 5 })
      .expect(401);

    // Not completed yet -> 409 INVALID_STATUS_TRANSITION
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ score: 5 })
      .expect(409)
      .expect('Content-Type', /application\/problem\+json/)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe(
          'INVALID_STATUS_TRANSITION',
        ),
      );

    // Confirm and complete
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);
    await bookingsService.completeDueBookings(
      new Date('2099-12-22T12:00:00.000Z'),
    );

    // Invalid score -> 400 VALIDATION_ERROR
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ score: 6 })
      .expect(400)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('VALIDATION_ERROR'),
      );

    // Outsider -> 403 FORBIDDEN
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .send({ score: 5 })
      .expect(403)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('FORBIDDEN'),
      );

    // Pupil rates educator -> 201 Created
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ score: 5, comment: 'Very helpful' })
      .expect(201)
      .expect((res) =>
        expect(res.body).toMatchObject({
          bookingId,
          raterId: pupil.userId,
          rateeId: educator.userId,
          score: 5,
          comment: 'Very helpful',
        }),
      );

    // Second rating by same user -> 409 ALREADY_RATED
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ score: 4 })
      .expect(409)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('ALREADY_RATED'),
      );

    // Educator rates pupil -> 201 Created
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/ratings`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({ score: 4 })
      .expect(201)
      .expect((res) =>
        expect(res.body).toMatchObject({
          bookingId,
          raterId: educator.userId,
          rateeId: pupil.userId,
          score: 4,
        }),
      );

    // Rated educator now appears in GET /api/lessons with educatorRating and minRating filter
    await lessonsService.registerLesson({
      educatorId: outsider.userId,
      subject: 'Operating Systems',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });

    const searchRes = await request(app.getHttpServer())
      .get('/api/lessons?minRating=4')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);

    expect(searchRes.body).toHaveLength(1);
    expect((searchRes.body as Array<Record<string, unknown>>)[0]).toMatchObject(
      {
        id: lesson.id,
        educatorId: educator.userId,
        educatorRating: 5,
      },
    );
  });
});
