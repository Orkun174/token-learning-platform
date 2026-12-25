import { HttpStatus, Logger } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import {
  createGithubOAuth,
  GITHUB_AUTHORIZE_URL,
  GITHUB_TOKEN_URL,
  GithubOAuth,
} from './github-oauth';

const CONFIG = { clientId: 'client-1', clientSecret: 'secret-1' };
const BASE_URL = 'https://demo.example';

function fakeFetch(answer: { status?: number; body?: unknown } | Error) {
  return jest.fn((url: string, init?: RequestInit) => {
    void url;
    void init;
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve(
          new Response(JSON.stringify(answer.body ?? {}), {
            status: answer.status ?? 200,
          }),
        );
  });
}

function withFetch(fetchImpl: ReturnType<typeof fakeFetch>): GithubOAuth {
  return new GithubOAuth(CONFIG, BASE_URL, fetchImpl);
}

async function problemOf(promise: Promise<unknown>) {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ProblemException);
  return (error as ProblemException).problem;
}

describe('GithubOAuth (US-01, #218)', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('start', () => {
    it('opens the GitHub page with the callback address and a new state each time', () => {
      const oauth = new GithubOAuth(CONFIG, BASE_URL);
      const first = oauth.start();
      const url = new URL(first.url);

      expect(url.origin + url.pathname).toBe(GITHUB_AUTHORIZE_URL);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: 'client-1',
        redirect_uri: `${BASE_URL}/auth/callback`,
        state: first.state,
      });
      expect(first.state).toHaveLength(43);
      expect(oauth.start().state).not.toBe(first.state);
      expect(first.url).not.toContain('secret-1');
    });

    it('returns to the web page with an error when it is not configured', () => {
      expect(new GithubOAuth(undefined, BASE_URL).start()).toEqual({
        url: `${BASE_URL}/auth/callback?error=provider_unavailable`,
      });
    });
  });

  describe('exchangeCode', () => {
    it('trades the code for a token with the client secret', async () => {
      const fetchImpl = fakeFetch({ body: { access_token: 'gho_real' } });

      await expect(
        withFetch(fetchImpl).exchangeCode({ code: 'c1', state: 's1' }, 's1'),
      ).resolves.toBe('gho_real');

      const [url, init] = fetchImpl.mock.calls[0];
      expect(url).toBe(GITHUB_TOKEN_URL);
      expect(JSON.parse(init?.body as string)).toEqual({
        client_id: 'client-1',
        client_secret: 'secret-1',
        code: 'c1',
        redirect_uri: `${BASE_URL}/auth/callback`,
      });
    });

    it.each([
      undefined,
      {},
      { code: 'c1' },
      { state: 's1' },
      { code: ' ', state: 's1' },
      { code: 1, state: 's1' },
    ])('rejects the body %j with 400', async (body) => {
      const fetchImpl = fakeFetch({});
      expect(
        await problemOf(withFetch(fetchImpl).exchangeCode(body, 's1')),
      ).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it.each([undefined, '', 's2', 's1-longer'])(
      'rejects a state that is not the one of this browser (%s)',
      async (expected) => {
        const fetchImpl = fakeFetch({ body: { access_token: 'gho_real' } });
        expect(
          await problemOf(
            withFetch(fetchImpl).exchangeCode(
              { code: 'c1', state: 's1' },
              expected,
            ),
          ),
        ).toMatchObject({ status: 400, code: 'INVALID_OAUTH_STATE' });
        expect(fetchImpl).not.toHaveBeenCalled();
      },
    );

    it('answers 401 for a wrong or used code', async () => {
      const oauth = withFetch(
        fakeFetch({ body: { error: 'bad_verification_code' } }),
      );
      expect(
        await problemOf(oauth.exchangeCode({ code: 'c1', state: 's1' }, 's1')),
      ).toMatchObject({
        status: HttpStatus.UNAUTHORIZED,
        code: 'INVALID_PROVIDER_TOKEN',
      });
    });

    it.each([
      ['a wrong secret', { body: { error: 'incorrect_client_credentials' } }],
      ['a server error', { status: 502 }],
      ['no connection', new Error('offline')],
    ])('answers 503 for %s', async (_name, answer) => {
      expect(
        await problemOf(
          withFetch(fakeFetch(answer)).exchangeCode(
            { code: 'c1', state: 's1' },
            's1',
          ),
        ),
      ).toMatchObject({ status: 503, code: 'PROVIDER_UNAVAILABLE' });
    });

    it('answers 503 when it is not configured', async () => {
      expect(
        await problemOf(
          new GithubOAuth(undefined, BASE_URL).exchangeCode(
            { code: 'c1', state: 's1' },
            's1',
          ),
        ),
      ).toMatchObject({ status: 503 });
    });
  });

  describe('createGithubOAuth', () => {
    const env = {
      NODE_ENV: 'production',
      GITHUB_CLIENT_ID: 'client-1',
      GITHUB_CLIENT_SECRET: 'secret-1',
      PUBLIC_BASE_URL: 'https://demo.example/',
    };

    it('is on with both settings and removes the last slash of the address', () => {
      const oauth = createGithubOAuth(env);
      expect(oauth.start().state).toBeDefined();
      expect(oauth.redirectUri).toBe('https://demo.example/auth/callback');
      expect(oauth.secureCookies).toBe(true);
    });

    it.each([
      { ...env, GITHUB_CLIENT_ID: '' },
      { ...env, GITHUB_CLIENT_SECRET: ' ' },
      { ...env, NODE_ENV: 'test', AUTH_PROVIDER_MODE: 'stub' },
    ])('is off without a setting or in stub mode', (settings) => {
      expect(createGithubOAuth(settings).start().state).toBeUndefined();
    });

    it('uses https://localhost by default, and plain cookies on http', () => {
      expect(createGithubOAuth({}).redirectUri).toBe(
        'https://localhost/auth/callback',
      );
      expect(
        createGithubOAuth({ PUBLIC_BASE_URL: 'http://localhost:5173' })
          .secureCookies,
      ).toBe(false);
    });
  });
});
