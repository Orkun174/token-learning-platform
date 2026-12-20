import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { stubSubject } from '../src/auth/provider-verifier';
import { BookingsService } from '../src/bookings/bookings.service';
import { PrismaService } from '../src/database/prisma.service';
import { resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
  role: 'USER' | 'ADMIN';
  isNewUser: boolean;
}

/**
 * #214: what only PostgreSQL can show. Two app instances stand for two
 * processes (two API replicas, or the API and the worker) on one database.
 * Runs when DATABASE_URL is set; CI runs it against a PostgreSQL service.
 */
const describeWithDatabase = process.env.DATABASE_URL
  ? describe
  : describe.skip;

describeWithDatabase('PostgreSQL storage (e2e, #214)', () => {
  const apps: INestApplication<App>[] = [];

  async function startApp(): Promise<INestApplication<App>> {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = configureApp(
      moduleFixture.createNestApplication<INestApplication<App>>(),
    );
    await app.init();
    apps.push(app);
    return app;
  }

  async function stopApp(app: INestApplication<App>): Promise<void> {
    apps.splice(apps.indexOf(app), 1);
    await app.close();
  }

  async function signIn(
    app: INestApplication<App>,
    token: string,
  ): Promise<SessionBody> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token })
      .expect(200);
    return res.body as SessionBody;
  }

  async function balance(app: INestApplication<App>, accessToken: string) {
    const res = await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    return res.body as { tokenBalance: number; heldTokens: number };
  }

  async function countTransactions(
    app: INestApplication<App>,
    type: string,
  ): Promise<number> {
    return app.get(PrismaService).root.ledgerTransaction.count({
      where: { type: type as never },
    });
  }

  /** Educator, pupil, a 5-token lesson and a PENDING booking. */
  async function pendingBooking(app: INestApplication<App>) {
    const educator = await signIn(app, 'gho_pg_educator');
    const pupil = await signIn(app, 'gho_pg_pupil');
    const lesson = await request(app.getHttpServer())
      .post('/api/lessons')
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({
        subject: 'Databases',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 5,
      })
      .expect(201);
    const booking = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({
        lessonId: (lesson.body as { id: string }).id,
        startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
      .expect(201);
    return {
      educator,
      pupil,
      bookingId: (booking.body as { id: string }).id,
    };
  }

  // Processes share JWT_SECRET, as in docker-compose.yml; without it each
  // instance would sign tokens with its own random secret.
  const savedSecret = process.env.JWT_SECRET;
  beforeAll(() => {
    process.env.JWT_SECRET = 'postgres-e2e-shared-secret-0123456789';
  });
  afterAll(() => {
    if (savedSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = savedSecret;
    }
  });

  beforeEach(async () => {
    await resetDatabase(await startApp());
  });

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it('keeps users, listings, bookings and the ledger after a restart', async () => {
    const first = apps[0];
    const { educator, pupil, bookingId } = await pendingBooking(first);
    await request(first.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);
    await stopApp(first);

    const restarted = await startApp();
    // The same sign-in finds the stored user: no second welcome grant.
    expect((await signIn(restarted, 'gho_pg_pupil')).isNewUser).toBe(false);
    expect(await balance(restarted, pupil.accessToken)).toMatchObject({
      tokenBalance: 5,
      heldTokens: 5,
    });
    const booking = await request(restarted.getHttpServer())
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);
    expect(booking.body).toMatchObject({ status: 'CONFIRMED' });
    const lessons = await request(restarted.getHttpServer())
      .get('/api/lessons?subject=Databases')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);
    expect(lessons.body).toHaveLength(1);
  });

  it('holds escrow once when two processes confirm the same booking', async () => {
    const first = apps[0];
    const second = await startApp();
    const { educator, pupil, bookingId } = await pendingBooking(first);

    // Each instance has its own in-process lock; only the row lock in
    // PostgreSQL keeps the two confirmations apart.
    const results = await Promise.allSettled([
      first.get(BookingsService).confirmBooking(educator.userId, bookingId),
      second.get(BookingsService).confirmBooking(educator.userId, bookingId),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected?.reason).toMatchObject({
      problem: { code: 'INVALID_STATUS_TRANSITION' },
    });
    expect(await countTransactions(first, 'ESCROW_HOLD')).toBe(1);
    expect(await balance(second, pupil.accessToken)).toMatchObject({
      tokenBalance: 5,
      heldTokens: 5,
    });
  });

  it('grants the welcome balance once when a new user signs in on two processes at once', async () => {
    const first = apps[0];
    const second = await startApp();

    const [a, b] = await Promise.all([
      signIn(first, 'gho_pg_twice'),
      signIn(second, 'gho_pg_twice'),
    ]);

    expect(a.userId).toBe(b.userId);
    expect([a.isNewUser, b.isNewUser].filter(Boolean)).toHaveLength(1);
    expect(await countTransactions(first, 'WELCOME_GRANT')).toBe(1);
    expect(await balance(first, a.accessToken)).toMatchObject({
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('leaves the booking PENDING when the escrow hold is rejected', async () => {
    const first = apps[0];
    const { educator, pupil, bookingId } = await pendingBooking(first);
    // The pupil has 10 tokens; the hold of 11 must fail and roll back.
    const prisma = first.get(PrismaService).root;
    await prisma.$executeRaw`
      UPDATE bookings SET token_cost = 11 WHERE id = ${bookingId}`;

    await request(first.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(409)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('INSUFFICIENT_TOKENS'),
      );

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
    });
    expect(booking.status).toBe('PENDING');
    expect(booking.meetingLink).toBeNull();
    expect(await countTransactions(first, 'ESCROW_HOLD')).toBe(0);
    expect(await balance(first, pupil.accessToken)).toMatchObject({
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('signs the demo admin in as ADMIN again after a reset and records its dispute refund as ADMIN', async () => {
    const app = apps[0];
    const prisma = app.get(PrismaService).root;
    expect((await signIn(app, 'demo-admin')).role).toBe('ADMIN');

    // The database is emptied; the next sign-in creates the admin again.
    await resetDatabase(app);
    const admin = await signIn(app, 'demo-admin');
    expect(admin).toMatchObject({ role: 'ADMIN', isNewUser: true });
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: admin.userId } }))
        .role,
    ).toBe('ADMIN');

    // A lesson that has started, so the pupil can open a dispute.
    const educator = await signIn(app, 'gho_pg_educator');
    const pupil = await signIn(app, 'gho_pg_pupil');
    const lesson = await request(app.getHttpServer())
      .post('/api/lessons')
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({
        subject: 'Disputes',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 5,
      })
      .expect(201);
    const booking = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({
        lessonId: (lesson.body as { id: string }).id,
        startsAt: new Date(Date.now() + 400).toISOString(),
      })
      .expect(201);
    const bookingId = (booking.body as { id: string }).id;
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const dispute = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ reason: 'EDUCATOR_ABSENT' })
      .expect(201);

    await request(app.getHttpServer())
      .post(
        `/api/admin/disputes/${(dispute.body as { id: string }).id}/resolution`,
      )
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'RESOLVED_REFUND' })
      .expect(200);

    const refund = await prisma.ledgerTransaction.findFirstOrThrow({
      where: { type: 'ESCROW_REFUND', bookingId },
    });
    expect(refund.createdBy).toBe('ADMIN');
    expect(await balance(app, pupil.accessToken)).toMatchObject({
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('gives the accounts in ADMIN_IDENTITIES the ADMIN role and no one else', async () => {
    const saved = process.env.ADMIN_IDENTITIES;
    process.env.ADMIN_IDENTITIES = `github:${stubSubject('github', 'gho_pg_boss')}`;
    try {
      const app = await startApp();
      const user = await signIn(app, 'gho_pg_staff');
      expect(user.role).toBe('USER');

      const boss = await signIn(app, 'gho_pg_boss');
      expect(boss.role).toBe('ADMIN');
      await request(app.getHttpServer())
        .get('/api/admin/disputes')
        .set('Authorization', `Bearer ${boss.accessToken}`)
        .expect(200);
    } finally {
      if (saved === undefined) {
        delete process.env.ADMIN_IDENTITIES;
      } else {
        process.env.ADMIN_IDENTITIES = saved;
      }
    }
  });
});
