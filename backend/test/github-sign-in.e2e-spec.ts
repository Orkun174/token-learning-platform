import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { GithubOAuth } from '../src/auth/github-oauth';
import { resetDatabase } from './database';

/** GitHub is replaced by a fake; every code gives the token of the same account. */
describe('GitHub sign-in (e2e, US-01 / #218)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const github = new GithubOAuth(
      { clientId: 'client-1', clientSecret: 'secret-1' },
      'https://localhost',
      () =>
        Promise.resolve(
          new Response(JSON.stringify({ access_token: 'gho_from_code' })),
        ),
    );
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GithubOAuth)
      .useValue(github)
      .compile();
    app = configureApp(moduleFixture.createNestApplication());
    await app.init();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function start(): Promise<{ state: string; cookie: string }> {
    const res = await request(app.getHttpServer())
      .get('/api/auth/github/start')
      .expect(302);
    const setCookie = res.get('Set-Cookie')?.[0] ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');
    return {
      state: new URL(res.headers.location).searchParams.get('state') ?? '',
      cookie: setCookie.split(';')[0],
    };
  }

  it('signs in and gives a session that works', async () => {
    const { state, cookie } = await start();
    const res = await request(app.getHttpServer())
      .post('/api/auth/github/callback')
      .set('Cookie', `other=1; ${cookie}`)
      .send({ code: 'c1', state })
      .expect(200);
    const session = res.body as {
      accessToken: string;
      userId: string;
      isNewUser: boolean;
    };
    expect(session.isNewUser).toBe(true);
    // The state cookie is removed, so the sign-in cannot be repeated.
    expect(res.get('Set-Cookie')?.[0]).toContain('tlp_oauth_state=;');

    const balance = await request(app.getHttpServer())
      .get('/api/wallet/balance')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    expect(balance.body).toMatchObject({ tokenBalance: 10 });

    // The same GitHub account signs in to the same user through `login`.
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ provider: 'github', token: 'gho_from_code' })
      .expect(200);
    expect(login.body).toMatchObject({
      userId: session.userId,
      isNewUser: false,
    });
  });

  it('refuses a sign-in that this browser did not start', async () => {
    const { state } = await start();
    const other = await start();
    for (const cookie of ['', other.cookie]) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/github/callback')
        .set('Cookie', cookie)
        .send({ code: 'c1', state })
        .expect(400);
      expect(res.type).toBe('application/problem+json');
      expect(res.body).toMatchObject({ code: 'INVALID_OAUTH_STATE' });
    }
  });
});
