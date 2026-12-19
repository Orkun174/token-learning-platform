import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AuditService } from '../src/audit/audit.service';
import { BookingsService } from '../src/bookings/bookings.service';
import { AuthTokenService } from '../src/common/auth/auth-token.service';
import { LessonsService } from '../src/lessons/lessons.service';
import { createAdminUser, resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
}

describe('Disputes API (e2e, US-13 / #120)', () => {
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

  it('opens a dispute for a confirmed booking, blocks auto-completion, and enforces access rules', async () => {
    const educator = await signIn('gho_edu_disputes');
    const pupil = await signIn('gho_pupil_disputes');

    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Databases',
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
      .post(`/api/bookings/${bookingId}/disputes`)
      .send({ reason: 'EDUCATOR_ABSENT' })
      .expect(401);

    // Pending booking cannot be disputed
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'EDUCATOR_ABSENT' })
      .expect(409)
      .expect('Content-Type', /application\/problem\+json/)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe(
          'INVALID_STATUS_TRANSITION',
        ),
      );

    // Confirm future booking -> cannot dispute before lesson starts (409 INVALID_STATUS_TRANSITION)
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'EDUCATOR_ABSENT' })
      .expect(409)
      .expect('Content-Type', /application\/problem\+json/)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe(
          'INVALID_STATUS_TRANSITION',
        ),
      );

    // Create and confirm a lesson that starts shortly, then wait until it has started
    const startedRes = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({
        lessonId: lesson.id,
        startsAt: new Date(Date.now() + 400).toISOString(),
      })
      .expect(201);
    const startedBookingId = (startedRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/bookings/${startedBookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);

    await new Promise((resolve) => setTimeout(resolve, 500));

    // Invalid reason -> 400
    await request(app.getHttpServer())
      .post(`/api/bookings/${startedBookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'NO_SUCH_REASON' })
      .expect(400)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('VALIDATION_ERROR'),
      );

    // Educator cannot open a dispute -> 403
    await request(app.getHttpServer())
      .post(`/api/bookings/${startedBookingId}/disputes`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({ reason: 'OTHER' })
      .expect(403)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('FORBIDDEN'),
      );

    // Pupil opens dispute -> 201 Created
    await request(app.getHttpServer())
      .post(`/api/bookings/${startedBookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'EDUCATOR_ABSENT', details: 'No show' })
      .expect(201)
      .expect((res) =>
        expect(res.body).toMatchObject({
          bookingId: startedBookingId,
          reason: 'EDUCATOR_ABSENT',
          status: 'OPEN',
          details: 'No show',
          resolution: null,
          resolvedAt: null,
        }),
      );

    // Booking status is DISPUTED and tokens remain held even after scheduler runs
    await bookingsService.completeDueBookings(
      new Date(Date.now() + 48 * 60 * 60 * 1000),
    );

    await request(app.getHttpServer())
      .get(`/api/bookings/${startedBookingId}`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect((res) =>
        expect((res.body as { status: string }).status).toBe('DISPUTED'),
      );

    // Both bookings (5 tokens each) are held in escrow; educator was not paid for the disputed one
    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({ userId: pupil.userId, tokenBalance: 0, heldTokens: 10 });
  });

  it('enforces ADMIN role on /api/admin/disputes and resolves disputes with refund and audit log (US-14 / #124)', async () => {
    const educator = await signIn('gho_edu_admin_dsp');
    const pupil = await signIn('gho_pupil_admin_dsp');
    const authTokenService = app.get(AuthTokenService);
    const auditService = app.get(AuditService);
    const adminToken = authTokenService.sign({
      userId: 'adm-e2e',
      role: 'ADMIN',
    });
    await createAdminUser(app, 'adm-e2e');

    const lesson = await lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Networks',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });

    const created = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({
        lessonId: lesson.id,
        startsAt: new Date(Date.now() + 400).toISOString(),
      })
      .expect(201);
    const bookingId = (created.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);

    await new Promise((resolve) => setTimeout(resolve, 500));

    const disputeRes = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'EDUCATOR_ABSENT', details: 'No show' })
      .expect(201);
    const disputeId = (disputeRes.body as { id: string }).id;

    // Unauthenticated -> 401; regular user -> 403 ADMIN_ROLE_REQUIRED
    await request(app.getHttpServer()).get('/api/admin/disputes').expect(401);
    await request(app.getHttpServer())
      .get('/api/admin/disputes')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(403)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('ADMIN_ROLE_REQUIRED'),
      );
    await request(app.getHttpServer())
      .post(`/api/admin/disputes/${disputeId}/resolution`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ decision: 'NO_SHOW' })
      .expect(403)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('ADMIN_ROLE_REQUIRED'),
      );

    // Admin lists OPEN disputes
    const listRes = await request(app.getHttpServer())
      .get('/api/admin/disputes?status=OPEN')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((listRes.body as Array<{ id: string }>).map((d) => d.id)).toEqual([
      disputeId,
    ]);

    // Admin resolves as NO_SHOW -> 200 OK, pupil refunded, booking NO_SHOW, audit logged
    await request(app.getHttpServer())
      .post(`/api/admin/disputes/${disputeId}/resolution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'NO_SHOW', note: 'Educator absent' })
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({
          id: disputeId,
          status: 'RESOLVED_REFUND',
          resolution: { decision: 'NO_SHOW', note: 'Educator absent' },
        }),
      );

    // Second resolution -> 409 DISPUTE_ALREADY_RESOLVED
    await request(app.getHttpServer())
      .post(`/api/admin/disputes/${disputeId}/resolution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'RESOLVED_RELEASE' })
      .expect(409)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe(
          'DISPUTE_ALREADY_RESOLVED',
        ),
      );

    // Booking is NO_SHOW and pupil received the 5-token refund
    await request(app.getHttpServer())
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect((res) =>
        expect((res.body as { status: string }).status).toBe('NO_SHOW'),
      );

    await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200)
      .expect({ userId: pupil.userId, tokenBalance: 10, heldTokens: 0 });

    expect(await auditService.listAll()).toHaveLength(1);
    expect((await auditService.listAll())[0]).toMatchObject({
      action: 'DISPUTE_RESOLVED',
      actorType: 'ADMIN',
      actorId: 'adm-e2e',
      targetId: disputeId,
    });
  });
});
