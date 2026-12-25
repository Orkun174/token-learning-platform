import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { LessonsService } from '../src/lessons/lessons.service';
import { resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
}

describe('Booking Messages API (e2e, US-20 / #129)', () => {
  let app: INestApplication<App>;
  let lessonsService: LessonsService;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(mod.createNestApplication());
    lessonsService = mod.get(LessonsService);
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

  it('enforces auth, participant access, limit 1..100, and latest-slice oldest-first ordering', async () => {
    const edu = await signIn('gho_edu_msg');
    const pupil = await signIn('gho_pupil_msg');
    const out = await signIn('gho_outsider_msg');

    const lsn = await lessonsService.registerLesson({
      educatorId: edu.userId,
      subject: 'Algorithms',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });

    const bkg = await request(app.getHttpServer())
      .post('/api/bookings')
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ lessonId: lsn.id, startsAt: '2099-12-20T10:00:00.000Z' })
      .expect(201);
    const id = (bkg.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/bookings/${id}/messages`)
      .expect(401);
    await request(app.getHttpServer())
      .post(`/api/bookings/${id}/messages`)
      .set('Authorization', `Bearer ${out.accessToken}`)
      .send({ text: 'Intrusion' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/bookings/${id}/messages`)
      .set('Authorization', `Bearer ${out.accessToken}`)
      .expect(403);

    for (const q of ['abc', '0', '101']) {
      await request(app.getHttpServer())
        .get(`/api/bookings/${id}/messages?limit=${q}`)
        .set('Authorization', `Bearer ${pupil.accessToken}`)
        .expect(400);
    }

    await request(app.getHttpServer())
      .post(`/api/bookings/${id}/messages`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ text: 'First message' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/bookings/${id}/messages`)
      .set('Authorization', `Bearer ${educatorAccess(edu)}`)
      .send({ text: 'Reply message' })
      .expect(201);

    const listRes = await request(app.getHttpServer())
      .get(`/api/bookings/${id}/messages`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);
    expect(
      (listRes.body as Array<{ text: string }>).map((m) => m.text),
    ).toEqual(['First message', 'Reply message']);

    const limitedRes = await request(app.getHttpServer())
      .get(`/api/bookings/${id}/messages?limit=1`)
      .set('Authorization', `Bearer ${edu.accessToken}`)
      .expect(200);
    expect(
      (limitedRes.body as Array<{ text: string }>).map((m) => m.text),
    ).toEqual(['Reply message']);
  });
});

function educatorAccess(edu: SessionBody): string {
  return edu.accessToken;
}
