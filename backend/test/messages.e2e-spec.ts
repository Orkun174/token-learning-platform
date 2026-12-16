import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { LessonsService } from '../src/lessons/lessons.service';

interface SessionBody {
  accessToken: string;
  userId: string;
}

describe('Booking Messages API (e2e, US-20 / #129)', () => {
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

  async function signIn(token: string): Promise<SessionBody> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token })
      .expect(200);
    return res.body as SessionBody;
  }

  it('enforces auth, participant access, limit query, and oldest-first message ordering', async () => {
    const educator = await signIn('gho_edu_msg');
    const pupil = await signIn('gho_pupil_msg');
    const outsider = await signIn('gho_outsider_msg');

    const lesson = lessonsService.registerLesson({
      educatorId: educator.userId,
      subject: 'Algorithms',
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

    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/messages`)
      .expect(401);
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .send({ text: 'Intrusion' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/bookings/${bookingId}/messages?limit=abc`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .send({ text: 'First message' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .send({ text: 'Reply message' })
      .expect(201);

    const listRes = await request(app.getHttpServer())
      .get(`/api/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${pupil.accessToken}`)
      .expect(200);
    expect(
      (listRes.body as Array<{ text: string }>).map((m) => m.text),
    ).toEqual(['First message', 'Reply message']);

    const limitedRes = await request(app.getHttpServer())
      .get(`/api/bookings/${bookingId}/messages?limit=1`)
      .set('Authorization', `Bearer ${educator.accessToken}`)
      .expect(200);
    expect(
      (limitedRes.body as Array<{ text: string }>).map((m) => m.text),
    ).toEqual(['First message']);
  });
});
