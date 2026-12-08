import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { LessonsService } from './../src/lessons/lessons.service';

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
    const lesson = lessonsService.registerLesson({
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
      .send({ lessonId: lesson.id, startsAt: '2026-12-22T14:00:00Z' })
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
        startsAt: '2026-12-22T14:00:00Z',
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
      .send({ lessonId: lesson.id, startsAt: '2026-12-22T14:00:00Z' })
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
});
