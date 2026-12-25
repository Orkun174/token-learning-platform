import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { LessonCompletionScheduler } from './../src/bookings/lesson-completion.scheduler';
import { LessonsService } from './../src/lessons/lessons.service';
import { resetDatabase } from './database';

interface AuthSessionBody {
  accessToken: string;
  userId: string;
  role: string;
  isNewUser: boolean;
}

interface BookingBody {
  id: string;
  tokenCost: number;
  status: string;
  meetingLink: string | null;
  disputeDeadline: string | null;
}

describe('API (e2e)', () => {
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

  it('GET /api/health', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect((res) =>
        expect((res.body as { status: string }).status).toBe('ok'),
      );
  });

  it('POST /api/bookings/:id/cancel refunds a confirmed booking once and rejects a second cancel (US-11)', async () => {
    const server = app.getHttpServer();
    const login = async (provider: string, token: string) =>
      (
        await request(server)
          .post('/api/auth/login')
          .send({ provider, token })
          .expect(200)
      ).body as AuthSessionBody;
    const educator = await login('github', 'gho_us11_educator');
    const pupil = await login('google', 'goog_us11_pupil');
    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Statistics',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 7,
    });
    const booking = (
      await request(server)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .send({ lessonId: lesson.id, startsAt: '2099-12-24T09:00:00Z' })
        .expect(201)
    ).body as BookingBody;
    await request(server)
      .post(`/api/bookings/${booking.id}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);

    await request(server)
      .post(`/api/bookings/${booking.id}/cancel`)
      .expect(401);

    await request(server)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body as BookingBody).toMatchObject({
          id: booking.id,
          status: 'CANCELLED',
          meetingLink: null,
        });
      });

    await request(server)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(409)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe(
          'INVALID_STATUS_TRANSITION',
        ),
      );

    await request(server)
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({ userId: pupil.userId, tokenBalance: 10, heldTokens: 0 });

    const pupilEntries = (
      await request(server)
        .get('/api/wallet/transactions')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(200)
    ).body as Array<{ type: string; amount: number; bookingId: string }>;
    expect(pupilEntries[0]).toMatchObject({
      type: 'ESCROW_REFUND',
      amount: 7,
      bookingId: booking.id,
    });
  });

  it('GET /api/wallet/balance returns 401 without a valid bearer token (US-04 / T-05)', async () => {
    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .expect(401)
      .expect('Content-Type', /application\/problem\+json/)
      .expect((res) => {
        expect((res.body as { code: string }).code).toBe('UNAUTHORIZED');
      });

    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);
  });

  it('supports login welcome grant, balance, transactions, booking creation and confirmation (US-03, US-04, US-05, US-09, US-10)', async () => {
    // 1. Educator & pupil sign in (US-03)
    const eduLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token: 'gho_educator_1' })
      .expect(200);
    const educator = eduLogin.body as AuthSessionBody;
    expect(educator.isNewUser).toBe(true);

    const pupilLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'google', token: 'goog_pupil_1' })
      .expect(200);
    const pupil = pupilLogin.body as AuthSessionBody;
    expect(pupil.isNewUser).toBe(true);

    // Repeated sign-in does not grant WELCOME_GRANT again (T-07)
    const pupilRelogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'google', token: 'goog_pupil_1' })
      .expect(200);
    expect((pupilRelogin.body as AuthSessionBody).isNewUser).toBe(false);

    // 2. Check balance (US-04)
    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({
        userId: pupil.userId,
        tokenBalance: 10,
        heldTokens: 0,
      });

    // 3. Register a lesson and request a booking (US-09)
    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Algorithms',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 6,
    });

    // Self-booking is rejected (403)
    await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({ lessonId: lesson.id, startsAt: '2099-12-22T14:00:00Z' })
      .expect(403)
      .expect((res) => {
        expect((res.body as { code: string }).code).toBe(
          'SELF_BOOKING_NOT_ALLOWED',
        );
      });

    // Pupil creates booking; server copies tokenCost=6
    const createdRes = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({
        lessonId: lesson.id,
        startsAt: '2099-12-22T14:00:00Z',
        tokenCost: 1,
      })
      .expect(201);
    const booking = createdRes.body as BookingBody;
    expect(booking.tokenCost).toBe(6);
    expect(booking.status).toBe('PENDING');

    // Duplicate slot returns 409 SLOT_UNAVAILABLE
    await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ lessonId: lesson.id, startsAt: '2099-12-22T14:00:00Z' })
      .expect(409)
      .expect((res) => {
        expect((res.body as { code: string }).code).toBe('SLOT_UNAVAILABLE');
      });

    // 4. Educator confirms booking -> ESCROW_HOLD (US-10)
    const confirmedRes = await request(app.getHttpServer())
      .post(`/api/bookings/${booking.id}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);
    const confirmed = confirmedRes.body as BookingBody;
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.meetingLink).toBeTruthy();
    expect(confirmed.disputeDeadline).toBeTruthy();

    // Re-confirming returns 409 INVALID_STATUS_TRANSITION
    await request(app.getHttpServer())
      .post(`/api/bookings/${booking.id}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(409)
      .expect((res) => {
        expect((res.body as { code: string }).code).toBe(
          'INVALID_STATUS_TRANSITION',
        );
      });

    // 5. Balance & transaction history (US-04, US-05)
    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({
        userId: pupil.userId,
        tokenBalance: 4,
        heldTokens: 6,
      });

    const txRes = await request(app.getHttpServer())
      .get('/api/wallet/transactions?limit=10')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);
    const entries = txRes.body as Array<{
      type: string;
      amount: number;
      bookingId: string | null;
    }>;
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      type: 'ESCROW_HOLD',
      amount: -6,
      bookingId: booking.id,
    });
    expect(entries[1]).toMatchObject({
      type: 'WELCOME_GRANT',
      amount: 10,
      bookingId: null,
    });

    // Invalid limits return 400 (T-30)
    await request(app.getHttpServer())
      .get('/api/wallet/transactions?limit=0')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/wallet/transactions?limit=101')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/wallet/transactions?limit=abc')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(400);
  });

  it('completes a lesson 24 hours after it ends and pays the educator once (US-12)', async () => {
    const server = app.getHttpServer();
    const login = async (provider: string, token: string) =>
      (
        await request(server)
          .post('/api/auth/login')
          .send({ provider, token })
          .expect(200)
      ).body as AuthSessionBody;
    const educator = await login('github', 'gho_us12_educator');
    const pupil = await login('google', 'goog_us12_pupil');

    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Databases',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 6,
    });
    const booking = (
      await request(server)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .send({ lessonId: lesson.id, startsAt: '2099-12-22T14:00:00Z' })
        .expect(201)
    ).body as BookingBody;
    const confirmed = (
      await request(server)
        .post(`/api/bookings/${booking.id}/confirm`)
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200)
    ).body as BookingBody;
    expect(confirmed.disputeDeadline).toBe('2099-12-23T15:00:00.000Z');

    // Run the scheduled job as it would run after the dispute window, twice.
    const scheduler = app.get(LessonCompletionScheduler);
    const afterWindow = new Date('2099-12-23T15:00:00.000Z');
    await expect(scheduler.runOnce(afterWindow)).resolves.toBe(1);
    await expect(scheduler.runOnce(afterWindow)).resolves.toBe(0);

    await request(server)
      .get(`/api/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect((res) =>
        expect((res.body as BookingBody).status).toBe('COMPLETED'),
      );

    await request(server)
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200)
      .expect({ userId: educator.userId, tokenBalance: 16, heldTokens: 0 });
    await request(server)
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({ userId: pupil.userId, tokenBalance: 4, heldTokens: 0 });

    const educatorEntries = (
      await request(server)
        .get('/api/wallet/transactions')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200)
    ).body as Array<{ type: string; amount: number; bookingId: string }>;
    expect(educatorEntries.filter((e) => e.type === 'ESCROW_RELEASE')).toEqual([
      expect.objectContaining({ amount: 6, bookingId: booking.id }),
    ]);
  });

  describe('error cases over HTTP', () => {
    const futureStart = (dayOffset: number): string =>
      new Date(
        Date.parse('2099-12-01T09:00:00Z') + dayOffset * 24 * 60 * 60 * 1000,
      ).toISOString();

    async function signIn(token: string): Promise<AuthSessionBody> {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ provider: 'github', token })
        .expect(200);
      return res.body as AuthSessionBody;
    }

    function expectCode(code: string) {
      return (res: { body: unknown; headers: Record<string, string> }) => {
        expect(res.headers['content-type']).toMatch(
          /application\/problem\+json/,
        );
        expect((res.body as { code: string }).code).toBe(code);
      };
    }

    it('POST /api/auth/login returns 400 for a bad body and 401 for an invalid or expired provider token (US-01 T-03)', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ provider: 'facebook', token: 'abc' })
        .expect(400)
        .expect(expectCode('VALIDATION_ERROR'));

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ provider: 'google', token: 'invalid_expired' })
        .expect(401)
        .expect(expectCode('INVALID_PROVIDER_TOKEN'));

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ provider: 'github', token: 'expired_token' })
        .expect(401)
        .expect(expectCode('INVALID_PROVIDER_TOKEN'));
    });

    it('booking and transaction endpoints return 401 without a bearer token', async () => {
      const server = app.getHttpServer();
      await request(server).get('/api/wallet/transactions').expect(401);
      await request(server).get('/api/bookings').expect(401);
      await request(server)
        .post('/api/bookings')
        .send({ lessonId: 'lsn-1', startsAt: futureStart(0) })
        .expect(401);
      await request(server).get('/api/bookings/bkg-1').expect(401);
      await request(server).post('/api/bookings/bkg-1/confirm').expect(401);
    });

    it('POST /api/bookings rejects past dates, unknown lessons, low balances and the repeat limit', async () => {
      const educator = await signIn('gho_edu_errors');
      const pupil = await signIn('gho_pupil_errors');
      const auth = `Bearer ${pupil.accessToken}`;
      const cheap = await lessonsService.registerLesson({
        educatorId: educator.userId,
        subject: 'Databases',
        level: 'BEGINNER',
        durationMinutes: 30,
        price: 1,
      });
      const expensive = await lessonsService.registerLesson({
        educatorId: educator.userId,
        subject: 'Compilers',
        level: 'ADVANCED',
        durationMinutes: 60,
        price: 11,
      });

      await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', auth)
        .send({ lessonId: cheap.id, startsAt: '2000-01-01T10:00:00Z' })
        .expect(400)
        .expect(expectCode('VALIDATION_ERROR'));

      await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', auth)
        .send({ lessonId: 'lsn-does-not-exist', startsAt: futureStart(0) })
        .expect(404)
        .expect(expectCode('NOT_FOUND'));

      // Welcome balance is 10 tokens, the lesson costs 11.
      await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', auth)
        .send({ lessonId: expensive.id, startsAt: futureStart(0) })
        .expect(409)
        .expect(expectCode('INSUFFICIENT_TOKENS'));

      for (let day = 0; day < 5; day += 1) {
        await request(app.getHttpServer())
          .post('/api/bookings')
          .set('Authorization', auth)
          .send({ lessonId: cheap.id, startsAt: futureStart(day) })
          .expect(201);
      }
      await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', auth)
        .send({ lessonId: cheap.id, startsAt: futureStart(5) })
        .expect(403)
        .expect(expectCode('REPEAT_LIMIT_REACHED'));
    });

    it('GET and confirm are limited to the booking participants', async () => {
      const educator = await signIn('gho_edu_access');
      const pupil = await signIn('gho_pupil_access');
      const outsider = await signIn('gho_outsider_access');
      const lesson = await lessonsService.registerLesson({
        educatorId: educator.userId,
        subject: 'Networks',
        level: 'INTERMEDIATE',
        durationMinutes: 45,
        price: 3,
      });

      const created = await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .send({ lessonId: lesson.id, startsAt: futureStart(0) })
        .expect(201);
      const bookingId = (created.body as BookingBody).id;

      await request(app.getHttpServer())
        .get(`/api/bookings/${bookingId}`)
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200)
        .expect((res) =>
          expect((res.body as BookingBody).status).toBe('PENDING'),
        );

      await request(app.getHttpServer())
        .get(`/api/bookings/${bookingId}`)
        .set('Authorization', `Bearer ${outsider.accessToken}`)
        .expect(403)
        .expect(expectCode('FORBIDDEN'));

      await request(app.getHttpServer())
        .get('/api/bookings/bkg-does-not-exist')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(404)
        .expect(expectCode('NOT_FOUND'));

      // The pupil cannot confirm their own request.
      await request(app.getHttpServer())
        .post(`/api/bookings/${bookingId}/confirm`)
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(403)
        .expect(expectCode('FORBIDDEN'));

      await request(app.getHttpServer())
        .post('/api/bookings/bkg-does-not-exist/confirm')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(404)
        .expect(expectCode('NOT_FOUND'));

      // Nothing was held by the failed attempts.
      await request(app.getHttpServer())
        .get('/api/wallet/balance')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(200)
        .expect({ userId: pupil.userId, tokenBalance: 10, heldTokens: 0 });

      // US-15 (T-26): only the two participants see the meeting link.
      const confirmed = await request(app.getHttpServer())
        .post(`/api/bookings/${bookingId}/confirm`)
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200);
      const { meetingLink } = confirmed.body as BookingBody;
      expect(meetingLink).toMatch(/^https:\/\//);

      for (const participant of [educator, pupil]) {
        await request(app.getHttpServer())
          .get(`/api/bookings/${bookingId}`)
          .set('Authorization', `Bearer ${participant.accessToken}`)
          .expect(200)
          .expect((res) =>
            expect((res.body as BookingBody).meetingLink).toBe(meetingLink),
          );
      }

      await request(app.getHttpServer())
        .get(`/api/bookings/${bookingId}`)
        .set('Authorization', `Bearer ${outsider.accessToken}`)
        .expect(403)
        .expect((res) =>
          expect(JSON.stringify(res.body)).not.toContain(meetingLink),
        );
    });

    it('GET /api/bookings lists only the signed-in user bookings and filters by status (#216)', async () => {
      const educator = await signIn('gho_edu_list');
      const pupil = await signIn('gho_pupil_list');
      const outsider = await signIn('gho_outsider_list');

      const educatorLesson = await lessonsService.registerLesson({
        educatorId: educator.userId,
        subject: 'Algorithms',
        level: 'INTERMEDIATE',
        durationMinutes: 60,
        price: 4,
      });
      const pupilLesson = await lessonsService.registerLesson({
        educatorId: pupil.userId,
        subject: 'SQL',
        level: 'BEGINNER',
        durationMinutes: 45,
        price: 3,
      });

      const pendingRes = await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .send({ lessonId: educatorLesson.id, startsAt: futureStart(0) })
        .expect(201);
      const pendingBooking = pendingRes.body as BookingBody;

      const confirmedRes = await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .send({ lessonId: educatorLesson.id, startsAt: futureStart(1) })
        .expect(201);
      const confirmedBooking = confirmedRes.body as BookingBody;

      await request(app.getHttpServer())
        .post(`/api/bookings/${confirmedBooking.id}/confirm`)
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200);

      // Outsider books pupil's lesson, so pupil participates as educator here.
      const asEducatorRes = await request(app.getHttpServer())
        .post('/api/bookings')
        .set('Authorization', `Bearer ${outsider.accessToken}`)
        .send({ lessonId: pupilLesson.id, startsAt: futureStart(2) })
        .expect(201);
      const asEducatorBooking = asEducatorRes.body as BookingBody;

      // Educator sees only bookings for their lesson (newest first).
      const educatorAll = await request(app.getHttpServer())
        .get('/api/bookings')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200);
      expect((educatorAll.body as BookingBody[]).map((b) => b.id)).toEqual([
        confirmedBooking.id,
        pendingBooking.id,
      ]);

      // Pupil sees bookings where they are pupil OR educator.
      const pupilAll = await request(app.getHttpServer())
        .get('/api/bookings')
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(200);
      expect((pupilAll.body as BookingBody[]).map((b) => b.id)).toEqual([
        asEducatorBooking.id,
        confirmedBooking.id,
        pendingBooking.id,
      ]);

      // Outsider sees only their own booking.
      const outsiderAll = await request(app.getHttpServer())
        .get('/api/bookings')
        .set('Authorization', `Bearer ${outsider.accessToken}`)
        .expect(200);
      expect((outsiderAll.body as BookingBody[]).map((b) => b.id)).toEqual([
        asEducatorBooking.id,
      ]);

      // Status filter works accurately.
      const onlyPending = await request(app.getHttpServer())
        .get('/api/bookings?status=PENDING')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200);
      expect((onlyPending.body as BookingBody[]).map((b) => b.id)).toEqual([
        pendingBooking.id,
      ]);

      const onlyConfirmed = await request(app.getHttpServer())
        .get('/api/bookings?status=CONFIRMED')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(200);
      expect((onlyConfirmed.body as BookingBody[]).map((b) => b.id)).toEqual([
        confirmedBooking.id,
      ]);

      // Invalid or repeated status returns 400 VALIDATION_ERROR.
      await request(app.getHttpServer())
        .get('/api/bookings?status=INVALID')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(400)
        .expect('Content-Type', /application\/problem\+json/)
        .expect(expectCode('VALIDATION_ERROR'));

      await request(app.getHttpServer())
        .get('/api/bookings?status=PENDING&status=CONFIRMED')
        .set('Authorization', `Bearer ${educator.accessToken}`)
        .expect(400)
        .expect(expectCode('VALIDATION_ERROR'));
    });
  });
});
