import { HttpStatus, Logger } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import {
  createProviderVerifier,
  GITHUB_USER_URL,
  GOOGLE_TOKENINFO_URL,
  OAuthProviderVerifier,
  readProviderMode,
  StubProviderVerifier,
} from './provider-verifier';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fakeFetch(...responses: Array<Response | Error>) {
  const queue = [...responses];
  return jest.fn((url: string, init?: RequestInit) => {
    void url;
    void init;
    const next = queue.shift();
    if (!next) {
      return Promise.reject(new Error('no response queued'));
    }
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
}

async function expectProblem(
  promise: Promise<unknown>,
  status: HttpStatus,
  code: string,
): Promise<void> {
  const err: unknown = await promise.then(
    () => {
      throw new Error('Expected a ProblemException');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ProblemException);
  expect((err as ProblemException).problem).toMatchObject({ status, code });
}

const inOneHour = (): number => Math.floor(Date.now() / 1000) + 3600;

describe('OAuthProviderVerifier', () => {
  describe('Google', () => {
    it('accepts a valid access token and returns the Google account id', async () => {
      const fetchMock = fakeFetch(
        jsonResponse(200, { sub: '1180', aud: 'client-1', exp: inOneHour() }),
      );
      const verifier = new OAuthProviderVerifier(
        fetchMock as never,
        'client-1',
      );

      await expect(verifier.verify('google', 'ya29.token')).resolves.toEqual({
        provider: 'google',
        subject: '1180',
      });
      expect(fetchMock.mock.calls[0][0]).toBe(
        `${GOOGLE_TOKENINFO_URL}?access_token=ya29.token`,
      );
    });

    it('checks an ID token (JWT) with the id_token parameter', async () => {
      const fetchMock = fakeFetch(
        jsonResponse(200, {
          sub: '77',
          azp: 'client-1',
          aud: 'other',
          exp: inOneHour(),
        }),
      );
      const verifier = new OAuthProviderVerifier(
        fetchMock as never,
        'client-1',
      );

      await expect(verifier.verify('google', 'eyJh.eyJz.sig')).resolves.toEqual(
        {
          provider: 'google',
          subject: '77',
        },
      );
      expect(fetchMock.mock.calls[0][0]).toBe(
        `${GOOGLE_TOKENINFO_URL}?id_token=eyJh.eyJz.sig`,
      );
    });

    it('rejects an invalid or expired token that Google answers with 400 (T-03)', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(
          jsonResponse(400, { error_description: 'Invalid Value' }),
        ) as never,
      );

      await expectProblem(
        verifier.verify('google', 'ya29.expired'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('rejects a token whose expiry time has passed (T-03)', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(
          jsonResponse(200, {
            sub: '1',
            exp: Math.floor(Date.now() / 1000) - 5,
          }),
        ) as never,
      );

      await expectProblem(
        verifier.verify('google', 'ya29.old'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('rejects a token issued to another application when GOOGLE_CLIENT_ID is set', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(
          jsonResponse(200, {
            sub: '1',
            aud: 'someone-else',
            azp: 'someone-else',
            exp: inOneHour(),
          }),
        ) as never,
        'client-1',
      );

      await expectProblem(
        verifier.verify('google', 'ya29.foreign'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('rejects a token without an account id', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(
          jsonResponse(200, { aud: 'client-1', exp: inOneHour() }),
        ) as never,
      );

      await expectProblem(
        verifier.verify('google', 'ya29.noscope'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('returns 503 PROVIDER_UNAVAILABLE when Google fails', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(jsonResponse(500, {})) as never,
      );

      await expectProblem(
        verifier.verify('google', 'ya29.token'),
        HttpStatus.SERVICE_UNAVAILABLE,
        'PROVIDER_UNAVAILABLE',
      );
    });
  });

  describe('GitHub', () => {
    it('accepts a valid token and returns the GitHub user id', async () => {
      const fetchMock = fakeFetch(
        jsonResponse(200, { id: 583231, login: 'octo' }),
      );
      const verifier = new OAuthProviderVerifier(fetchMock as never);

      await expect(verifier.verify('github', 'gho_abc')).resolves.toEqual({
        provider: 'github',
        subject: '583231',
      });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(GITHUB_USER_URL);
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        'Bearer gho_abc',
      );
    });

    it('rejects an invalid, revoked or expired token that GitHub answers with 401 (T-03)', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(jsonResponse(401, { message: 'Bad credentials' })) as never,
      );

      await expectProblem(
        verifier.verify('github', 'gho_expired'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('rejects a response without a user id', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(jsonResponse(200, { login: 'ghost' })) as never,
      );

      await expectProblem(
        verifier.verify('github', 'gho_odd'),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    });

    it('returns 503 PROVIDER_UNAVAILABLE when GitHub cannot be reached', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(new Error('ECONNRESET')) as never,
      );

      await expectProblem(
        verifier.verify('github', 'gho_abc'),
        HttpStatus.SERVICE_UNAVAILABLE,
        'PROVIDER_UNAVAILABLE',
      );
    });

    it('returns 503 PROVIDER_UNAVAILABLE when GitHub limits the requests', async () => {
      const verifier = new OAuthProviderVerifier(
        fakeFetch(jsonResponse(403, { message: 'rate limit' })) as never,
      );

      await expectProblem(
        verifier.verify('github', 'gho_abc'),
        HttpStatus.SERVICE_UNAVAILABLE,
        'PROVIDER_UNAVAILABLE',
      );
    });
  });
});

describe('StubProviderVerifier', () => {
  const stub = new StubProviderVerifier();

  it('maps the same token to the same account id', async () => {
    const a = await stub.verify('github', 'gho_user');
    const b = await stub.verify('github', 'gho_user');
    expect(a).toEqual(b);
    expect(a.subject).toHaveLength(16);
  });

  it.each(['invalid', 'invalid_token', 'expired_token'])(
    'rejects "%s" with 401 INVALID_PROVIDER_TOKEN',
    async (token) => {
      await expectProblem(
        stub.verify('google', token),
        HttpStatus.UNAUTHORIZED,
        'INVALID_PROVIDER_TOKEN',
      );
    },
  );
});

describe('readProviderMode / createProviderVerifier', () => {
  it('uses the real providers in production and the stub elsewhere by default', () => {
    expect(readProviderMode({ NODE_ENV: 'production' })).toBe('oauth');
    expect(readProviderMode({ NODE_ENV: 'development' })).toBe('stub');
    expect(readProviderMode({})).toBe('stub');
  });

  it('honours AUTH_PROVIDER_MODE', () => {
    expect(readProviderMode({ AUTH_PROVIDER_MODE: 'OAuth' })).toBe('oauth');
    expect(
      readProviderMode({ NODE_ENV: 'test', AUTH_PROVIDER_MODE: 'stub' }),
    ).toBe('stub');
  });

  it('refuses the stub in production and unknown modes', () => {
    expect(() =>
      readProviderMode({ NODE_ENV: 'production', AUTH_PROVIDER_MODE: 'stub' }),
    ).toThrow(/not allowed/);
    expect(() => readProviderMode({ AUTH_PROVIDER_MODE: 'magic' })).toThrow(
      /must be "oauth" or "stub"/,
    );
  });

  it('builds the verifier that matches the mode', () => {
    expect(
      createProviderVerifier({ AUTH_PROVIDER_MODE: 'oauth' }),
    ).toBeInstanceOf(OAuthProviderVerifier);
    expect(createProviderVerifier({})).toBeInstanceOf(StubProviderVerifier);
  });

  it('turns Google sign-in off in production while GOOGLE_CLIENT_ID is missing', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const verifier = createProviderVerifier({ NODE_ENV: 'production' });

    await expectProblem(
      verifier.verify('google', 'ya29.token'),
      HttpStatus.SERVICE_UNAVAILABLE,
      'PROVIDER_UNAVAILABLE',
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('GOOGLE_CLIENT_ID is not set'),
    );
    warn.mockRestore();
  });

  it('never calls Google without a client id when the client id is required', async () => {
    const fetchMock = fakeFetch(jsonResponse(200, { sub: '1' }));
    const verifier = new OAuthProviderVerifier(
      fetchMock as never,
      undefined,
      true,
    );

    await expectProblem(
      verifier.verify('google', 'ya29.token'),
      HttpStatus.SERVICE_UNAVAILABLE,
      'PROVIDER_UNAVAILABLE',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps GitHub sign-in working in production without GOOGLE_CLIENT_ID', async () => {
    const fetchMock = fakeFetch(jsonResponse(200, { id: 42 }));
    const verifier = new OAuthProviderVerifier(
      fetchMock as never,
      undefined,
      true,
    );

    await expect(verifier.verify('github', 'gho_abc')).resolves.toEqual({
      provider: 'github',
      subject: '42',
    });
  });

  it('accepts Google tokens of our own client in production', async () => {
    const verifier = new OAuthProviderVerifier(
      fakeFetch(
        jsonResponse(200, { sub: '5', aud: 'our-client', exp: inOneHour() }),
      ) as never,
      'our-client',
      true,
    );

    await expect(verifier.verify('google', 'ya29.ok')).resolves.toEqual({
      provider: 'google',
      subject: '5',
    });
  });
});
