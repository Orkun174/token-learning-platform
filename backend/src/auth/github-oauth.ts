import { HttpStatus, Logger } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ProblemException } from '../common/problem.exception';
import {
  invalidProviderToken,
  providerUnavailable,
  readProviderMode,
} from './provider-verifier';

export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

/** The web page that GitHub returns to; it sends the code to the API. */
export const WEB_CALLBACK_PATH = '/auth/callback';

const DEFAULT_PUBLIC_BASE_URL = 'https://localhost';
const EXCHANGE_TIMEOUT_MS = 5000;

export interface GithubOAuthConfig {
  clientId: string;
  clientSecret: string;
}

/**
 * GitHub sign-in without pasting a token (#218), the OAuth 2.0 authorization
 * code flow:
 *
 * 1. `start` sends the browser to GitHub with a random `state`, which the
 *    controller also keeps in an HttpOnly cookie.
 * 2. GitHub returns to the web page `WEB_CALLBACK_PATH` with a one-time code.
 * 3. `exchangeCode` checks the `state` and trades the code for a GitHub token
 *    with the client secret, which never leaves the server.
 *
 * The token then goes through the same check as `POST /auth/login`. No scope
 * is requested: the public account id is all the platform stores.
 */
export class GithubOAuth {
  private readonly logger = new Logger(GithubOAuth.name);

  constructor(
    private readonly config: GithubOAuthConfig | undefined,
    private readonly publicBaseUrl: string = DEFAULT_PUBLIC_BASE_URL,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  /** Cookies are marked Secure unless the platform runs on plain HTTP locally. */
  get secureCookies(): boolean {
    return !this.publicBaseUrl.startsWith('http://');
  }

  get redirectUri(): string {
    return `${this.publicBaseUrl}${WEB_CALLBACK_PATH}`;
  }

  /** The GitHub page to open, or the web page with an error when GitHub sign-in is off. */
  start(): { url: string; state?: string } {
    if (!this.config) {
      return { url: `${this.redirectUri}?error=provider_unavailable` };
    }
    const state = randomBytes(32).toString('base64url');
    const query = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.redirectUri,
      state,
    });
    return { url: `${GITHUB_AUTHORIZE_URL}?${query.toString()}`, state };
  }

  /** Returns the GitHub access token for the code of this browser's sign-in. */
  async exchangeCode(
    body: unknown,
    expectedState: string | undefined,
  ): Promise<string> {
    const { code, state } = (body ?? {}) as Record<string, unknown>;
    if (
      typeof code !== 'string' ||
      code.trim() === '' ||
      typeof state !== 'string' ||
      state === ''
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'code and state must be non-empty strings',
      );
    }
    if (!expectedState || !sameText(state, expectedState)) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid sign-in state',
        'INVALID_OAUTH_STATE',
        'This sign-in was not started in this browser or has expired; start again',
      );
    }
    if (!this.config) {
      throw providerUnavailable('github');
    }

    const response = await this.requestToken(code.trim(), this.config);
    if (!response.ok) {
      throw providerUnavailable('github');
    }
    // GitHub answers 200 also for errors, with an `error` field.
    const result = (await response.json().catch(() => ({}))) as {
      access_token?: unknown;
      error?: unknown;
    };
    if (typeof result.access_token === 'string' && result.access_token) {
      return result.access_token;
    }
    if (result.error === 'bad_verification_code') {
      throw invalidProviderToken('The GitHub sign-in code is wrong or expired');
    }
    // For example incorrect_client_credentials: a server setting is wrong.
    this.logger.error(
      `GitHub refused the code exchange: ${String(result.error)}`,
    );
    throw providerUnavailable('github');
  }

  private async requestToken(
    code: string,
    config: GithubOAuthConfig,
  ): Promise<Response> {
    try {
      return await this.fetchImpl(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'token-learning-platform',
        },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: this.redirectUri,
        }),
        signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS),
      });
    } catch {
      throw providerUnavailable('github');
    }
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * GitHub sign-in is on when `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are
 * set. It stays off in stub mode: the stub derives the account from the token
 * text, so every real GitHub sign-in would create a new user.
 */
export function createGithubOAuth(
  env: NodeJS.ProcessEnv = process.env,
): GithubOAuth {
  const clientId = env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim();
  const baseUrl =
    env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_BASE_URL;
  const enabled = clientId && clientSecret && readProviderMode(env) === 'oauth';
  if (!enabled) {
    new Logger('Auth').log(
      'GitHub sign-in pages are off (they need GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and AUTH_PROVIDER_MODE=oauth)',
    );
  }
  return new GithubOAuth(
    enabled ? { clientId, clientSecret } : undefined,
    baseUrl,
  );
}
