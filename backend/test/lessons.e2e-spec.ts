import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { resetDatabase } from './database';

describe('Lessons API (e2e)', () => {
  const url = '/api/lessons/price-suggestion';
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

  const login = async (): Promise<string> => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token: 'gho_lessons_educator' })
      .expect(200);
    return (response.body as { accessToken: string }).accessToken;
  };

  it('returns 401 without an access token (US-06)', () => {
    return request(app.getHttpServer())
      .get(url)
      .query({ subject: 'Python', level: 'BEGINNER' })
      .expect(401);
  });

  it('returns the suggested price and range (US-06)', async () => {
    const token = await login();

    await request(app.getHttpServer())
      .get(url)
      .query({ subject: 'Python', level: 'BEGINNER' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect((res) =>
        expect(res.body).toEqual({
          subject: 'Python',
          level: 'BEGINNER',
          suggestedPrice: 10,
          minPrice: 5,
          maxPrice: 15,
        }),
      );
  });

  it('returns 400 when the level is missing (US-06)', async () => {
    const token = await login();

    await request(app.getHttpServer())
      .get(url)
      .query({ subject: 'Python' })
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  const listing = {
    subject: 'Python',
    level: 'BEGINNER',
    durationMinutes: 60,
    price: 10,
  };

  it('returns 401 when publishing without an access token (US-07)', () => {
    return request(app.getHttpServer())
      .post('/api/lessons')
      .send(listing)
      .expect(401);
  });

  it('returns 201 for a new listing and finds it in the search (US-07, US-08)', async () => {
    const token = await login();

    await request(app.getHttpServer())
      .post('/api/lessons')
      .set('Authorization', `Bearer ${token}`)
      .send(listing)
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/lessons')
      .query({ subject: 'Python', maxPrice: 15 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect((res) => expect(res.body).toHaveLength(1));
  });

  it('returns 400 PRICE_OUT_OF_RANGE for a too high price (US-07)', async () => {
    const token = await login();

    await request(app.getHttpServer())
      .post('/api/lessons')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subject: 'Python',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 20,
      })
      .expect(400)
      .expect((res) =>
        expect((res.body as { code: string }).code).toBe('PRICE_OUT_OF_RANGE'),
      );
  });
});
