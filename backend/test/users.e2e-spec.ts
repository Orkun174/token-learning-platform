import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { resetDatabase } from './database';

interface SessionBody {
  accessToken: string;
  userId: string;
}

interface ProfileBody {
  userId: string;
  displayName: string;
  bio?: string;
  skills: string[];
  interests: string[];
  availability: Array<{
    dayOfWeek: string;
    startTime: string;
    endTime: string;
  }>;
  ratingAverage: number;
  ratingCount: number;
  role: string;
}

describe('Profile API (e2e, US-02 / #126)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = configureApp(moduleFixture.createNestApplication());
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

  it('requires a signed-in user', async () => {
    await request(app.getHttpServer()).get('/api/users/me').expect(401);
    await request(app.getHttpServer())
      .patch('/api/users/me')
      .send({ bio: 'x' })
      .expect(401);
  });

  it('shows an empty profile, saves changes and keeps them', async () => {
    const session = await signIn('gho_profile_owner');
    const auth = { Authorization: `Bearer ${session.accessToken}` };

    const empty = await request(app.getHttpServer())
      .get('/api/users/me')
      .set(auth)
      .expect(200);
    expect(empty.body).toMatchObject({
      userId: session.userId,
      displayName: '',
      skills: [],
      interests: [],
      availability: [],
      ratingAverage: 0,
      ratingCount: 0,
      role: 'USER',
    });

    const patched = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth)
      .send({
        displayName: 'Ayşe K.',
        bio: 'I teach algebra',
        skills: ['Linear Algebra'],
        interests: ['Spanish'],
        availability: [
          { dayOfWeek: 'TUE', startTime: '10:00', endTime: '11:30' },
          { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
        ],
      })
      .expect(200);
    const body = patched.body as ProfileBody;
    expect(body).toMatchObject({
      displayName: 'Ayşe K.',
      bio: 'I teach algebra',
      skills: ['Linear Algebra'],
      interests: ['Spanish'],
    });
    // Slots come back in week order, whatever order they were sent in.
    expect(body.availability).toEqual([
      { dayOfWeek: 'MON', startTime: '18:00', endTime: '20:00' },
      { dayOfWeek: 'TUE', startTime: '10:00', endTime: '11:30' },
    ]);

    const again = await request(app.getHttpServer())
      .get('/api/users/me')
      .set(auth)
      .expect(200);
    expect(again.body).toEqual(body);
  });

  it('changes only the fields that are sent', async () => {
    const session = await signIn('gho_profile_partial');
    const auth = { Authorization: `Bearer ${session.accessToken}` };
    await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth)
      .send({ skills: ['Algebra'], availability: [] })
      .expect(200);

    const res = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth)
      .send({ bio: 'Hello' })
      .expect(200);

    expect(res.body).toMatchObject({ bio: 'Hello', skills: ['Algebra'] });
  });

  it('keeps the profiles of two users apart', async () => {
    const first = await signIn('gho_profile_first');
    const second = await signIn('gho_profile_second');
    await request(app.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .send({ displayName: 'First' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${second.accessToken}`)
      .expect(200);

    expect((res.body as ProfileBody).displayName).toBe('');
  });

  it('answers 400 INVALID_AVAILABILITY_RANGE when a range ends before it starts', async () => {
    const session = await signIn('gho_profile_range');
    const auth = { Authorization: `Bearer ${session.accessToken}` };

    const res = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth)
      .send({
        bio: 'Must not be saved',
        availability: [
          { dayOfWeek: 'WED', startTime: '20:00', endTime: '18:00' },
        ],
      })
      .expect(400);

    expect(res.type).toBe('application/problem+json');
    expect(res.body).toMatchObject({
      status: 400,
      code: 'INVALID_AVAILABILITY_RANGE',
    });
    const profile = await request(app.getHttpServer())
      .get('/api/users/me')
      .set(auth)
      .expect(200);
    expect((profile.body as ProfileBody).bio).toBeUndefined();
  });

  it('answers 400 VALIDATION_ERROR for an empty or malformed body', async () => {
    const session = await signIn('gho_profile_invalid');
    const auth = { Authorization: `Bearer ${session.accessToken}` };

    for (const body of [
      {},
      { displayName: '' },
      { skills: 'Algebra' },
      {
        availability: [
          { dayOfWeek: 'MON', startTime: '9:00', endTime: '10:00' },
        ],
      },
    ]) {
      const res = await request(app.getHttpServer())
        .patch('/api/users/me')
        .set(auth)
        .send(body)
        .expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });
});
