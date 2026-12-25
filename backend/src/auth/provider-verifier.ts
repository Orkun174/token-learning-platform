import { HttpStatus, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ProblemException } from '../common/problem.exception';

export type AuthProvider = 'google' | 'github';

/** The account the provider token belongs to. */
export interface ProviderIdentity {
  provider: AuthProvider;
  /** Stable account id at the provider (Google `sub`, GitHub numeric `id`). */
  subject: string;
}

/**
 * Checks an OAuth provider token and returns the account it belongs to (US-01 T-01).
 * Throws 401 `INVALID_PROVIDER_TOKEN` for an invalid or expired token and
 * 503 `PROVIDER_UNAVAILABLE` when the provider cannot be reached.
 */
export abstract class ProviderVerifier {
  abstract verify(
    provider: AuthProvider,
    token: string,
  ): Promise<ProviderIdentity>;
}

export type ProviderMode = 'oauth' | 'stub';

export const GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
export const GITHUB_USER_URL = 'https://api.github.com/user';
const PROVIDER_TIMEOUT_MS = 5000;

export function invalidProviderToken(detail: string): ProblemException {
  return new ProblemException(
    HttpStatus.UNAUTHORIZED,
    'Invalid provider token',
    'INVALID_PROVIDER_TOKEN',
    detail,
  );
}

export function providerUnavailable(provider: AuthProvider): ProblemException {
  return new ProblemException(
    HttpStatus.SERVICE_UNAVAILABLE,
    'Provider unavailable',
    'PROVIDER_UNAVAILABLE',
    `The ${provider} sign-in service could not be reached, try again later`,
  );
}

/**
 * Reads `AUTH_PROVIDER_MODE`. Production always checks tokens with the real
 * providers; other environments default to the stub so local runs, the demo
 * data and the tests work without provider accounts.
 */
export function readProviderMode(
  env: NodeJS.ProcessEnv = process.env,
): ProviderMode {
  const raw = env.AUTH_PROVIDER_MODE?.trim().toLowerCase();
  const isProduction = env.NODE_ENV === 'production';
  if (!raw) {
    return isProduction ? 'oauth' : 'stub';
  }
  if (raw !== 'oauth' && raw !== 'stub') {
    throw new Error(
      `AUTH_PROVIDER_MODE must be "oauth" or "stub", got "${raw}"`,
    );
  }
  if (raw === 'stub' && isProduction) {
    throw new Error(
      'AUTH_PROVIDER_MODE=stub is not allowed when NODE_ENV is production',
    );
  }
  return raw;
}

/**
 * Verifies tokens with Google and GitHub (ADR-06):
 * - Google: the tokeninfo endpoint accepts both access tokens and ID tokens; an
 *   invalid or expired token is answered with 400. When `GOOGLE_CLIENT_ID` is
 *   set, the token must have been issued to that client. With
 *   `requireGoogleClientId` (always in production) Google sign-in is turned
 *   off while `GOOGLE_CLIENT_ID` is missing, so a token issued to another
 *   application can never sign anyone in.
 * - GitHub: `GET /user` with the token; an invalid, revoked or expired token is
 *   answered with 401.
 */
export class OAuthProviderVerifier extends ProviderVerifier {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly googleClientId:
      string | undefined = process.env.GOOGLE_CLIENT_ID?.trim() || undefined,
    private readonly requireGoogleClientId = false,
  ) {
    super();
  }

  verify(provider: AuthProvider, token: string): Promise<ProviderIdentity> {
    return provider === 'google'
      ? this.verifyGoogle(token)
      : this.verifyGithub(token);
  }

  private async verifyGoogle(token: string): Promise<ProviderIdentity> {
    if (this.requireGoogleClientId && !this.googleClientId) {
      throw new ProblemException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'Provider unavailable',
        'PROVIDER_UNAVAILABLE',
        'Google sign-in is not configured on this server (GOOGLE_CLIENT_ID is not set)',
      );
    }
    // An ID token is a JWT (three dot-separated parts); anything else is an access token.
    const param = token.split('.').length === 3 ? 'id_token' : 'access_token';
    const url = `${GOOGLE_TOKENINFO_URL}?${param}=${encodeURIComponent(token)}`;
    const response = await this.call('google', url, {});

    if (response.status === 400 || response.status === 401) {
      throw invalidProviderToken(
        'Google rejected the token: it is invalid or expired',
      );
    }
    if (!response.ok) {
      throw providerUnavailable('google');
    }

    const info = (await response.json()) as {
      sub?: unknown;
      aud?: unknown;
      azp?: unknown;
      exp?: unknown;
    };
    if (typeof info.sub !== 'string' || info.sub.length === 0) {
      throw invalidProviderToken(
        'The Google token carries no account id (request the openid scope)',
      );
    }
    const exp = Number(info.exp);
    if (Number.isFinite(exp) && exp * 1000 <= Date.now()) {
      throw invalidProviderToken('The Google token has expired');
    }
    if (
      this.googleClientId &&
      info.aud !== this.googleClientId &&
      info.azp !== this.googleClientId
    ) {
      throw invalidProviderToken(
        'The Google token was issued to another application',
      );
    }
    return { provider: 'google', subject: info.sub };
  }

  private async verifyGithub(token: string): Promise<ProviderIdentity> {
    const response = await this.call('github', GITHUB_USER_URL, {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'token-learning-platform',
      'X-GitHub-Api-Version': '2022-11-28',
    });

    if (response.status === 401) {
      throw invalidProviderToken(
        'GitHub rejected the token: it is invalid, revoked or expired',
      );
    }
    if (!response.ok) {
      throw providerUnavailable('github');
    }

    const user = (await response.json()) as { id?: unknown };
    if (typeof user.id !== 'number' && typeof user.id !== 'string') {
      throw invalidProviderToken(
        'The GitHub token is not linked to a user account',
      );
    }
    return { provider: 'github', subject: String(user.id) };
  }

  private async call(
    provider: AuthProvider,
    url: string,
    headers: Record<string, string>,
  ): Promise<Response> {
    try {
      return await this.fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
    } catch {
      throw providerUnavailable(provider);
    }
  }
}

/**
 * Development and test verifier: accepts any token except those starting with
 * `invalid` or `expired`, and derives a stable account id from the token, so the
 * same token always signs in the same user. Never used in production.
 */
export class StubProviderVerifier extends ProviderVerifier {
  verify(provider: AuthProvider, token: string): Promise<ProviderIdentity> {
    if (token.startsWith('invalid') || token.startsWith('expired')) {
      return Promise.reject(
        invalidProviderToken('The OAuth provider token is invalid or expired'),
      );
    }
    return Promise.resolve({ provider, subject: stubSubject(provider, token) });
  }
}

/** The account id the stub verifier gives a token: the same token, the same user. */
export function stubSubject(provider: AuthProvider, token: string): string {
  return createHash('sha256')
    .update(`${provider}:${token}`)
    .digest('hex')
    .slice(0, 16);
}

export function createProviderVerifier(
  env: NodeJS.ProcessEnv = process.env,
): ProviderVerifier {
  if (readProviderMode(env) === 'stub') {
    return new StubProviderVerifier();
  }
  const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || undefined;
  const isProduction = env.NODE_ENV === 'production';
  if (isProduction && !googleClientId) {
    new Logger('Auth').warn(
      'GOOGLE_CLIENT_ID is not set: Google sign-in is turned off, GitHub sign-in still works',
    );
  }
  return new OAuthProviderVerifier(fetch, googleClientId, isProduction);
}
