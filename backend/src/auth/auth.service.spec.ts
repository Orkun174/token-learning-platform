import { HttpStatus } from '@nestjs/common';
import { AuthTokenService } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import { LedgerStore } from '../wallet/ledger.store';
import {
  DEFAULT_WELCOME_GRANT_TOKENS,
  WalletService,
} from '../wallet/wallet.service';
import { AuthService } from './auth.service';
import {
  AuthProvider,
  invalidProviderToken,
  ProviderIdentity,
  ProviderVerifier,
  StubProviderVerifier,
} from './provider-verifier';

/** Resolves every token to the account id written after the colon, e.g. "ok:42". */
class FakeVerifier extends ProviderVerifier {
  readonly calls: Array<{ provider: AuthProvider; token: string }> = [];

  verify(provider: AuthProvider, token: string): Promise<ProviderIdentity> {
    this.calls.push({ provider, token });
    if (!token.startsWith('ok:')) {
      return Promise.reject(invalidProviderToken('rejected by the fake'));
    }
    return Promise.resolve({ provider, subject: token.slice(3) });
  }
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

describe('AuthService (US-01 sign-in, US-03 welcome grant)', () => {
  let authTokenService: AuthTokenService;
  let walletService: WalletService;
  let verifier: FakeVerifier;
  let authService: AuthService;

  beforeEach(() => {
    authTokenService = new AuthTokenService();
    walletService = new WalletService(new LedgerStore());
    verifier = new FakeVerifier();
    authService = new AuthService(authTokenService, walletService, verifier);
  });

  it('returns a session for a valid token and marks the first sign-in as new (T-02)', async () => {
    const first = await authService.login({
      provider: 'github',
      token: 'ok:101',
    });

    expect(first.isNewUser).toBe(true);
    expect(first.role).toBe('USER');
    expect(authTokenService.verify(first.accessToken)).toEqual({
      userId: first.userId,
      role: 'USER',
    });
    expect(await walletService.getBalance(first.userId)).toEqual({
      userId: first.userId,
      tokenBalance: DEFAULT_WELCOME_GRANT_TOKENS,
      heldTokens: 0,
    });
  });

  it('signs the same provider account in as the same user without a second grant (T-02)', async () => {
    const first = await authService.login({
      provider: 'github',
      token: 'ok:101',
    });
    // A new token of the same GitHub account (e.g. after it was refreshed).
    const second = await authService.login({
      provider: 'github',
      token: 'ok:101',
    });

    expect(second.userId).toBe(first.userId);
    expect(second.isNewUser).toBe(false);
    expect((await walletService.getBalance(first.userId)).tokenBalance).toBe(
      DEFAULT_WELCOME_GRANT_TOKENS,
    );
    expect(await walletService.listTransactions(first.userId)).toHaveLength(1);
  });

  it('keeps Google and GitHub accounts with the same id apart', async () => {
    const google = await authService.login({
      provider: 'google',
      token: 'ok:7',
    });
    const github = await authService.login({
      provider: 'github',
      token: 'ok:7',
    });

    expect(github.userId).not.toBe(google.userId);
    expect(github.isNewUser).toBe(true);
  });

  it('creates one user when the same account signs in twice in parallel', async () => {
    const [a, b] = await Promise.all([
      authService.login({ provider: 'google', token: 'ok:55' }),
      authService.login({ provider: 'google', token: 'ok:55' }),
    ]);

    expect(a.userId).toBe(b.userId);
    expect([a.isNewUser, b.isNewUser].filter(Boolean)).toHaveLength(1);
    expect(await walletService.listTransactions(a.userId)).toHaveLength(1);
  });

  it('passes the trimmed token to the provider check (T-01)', async () => {
    await authService.login({ provider: 'google', token: '  ok:9  ' });

    expect(verifier.calls).toEqual([{ provider: 'google', token: 'ok:9' }]);
  });

  it('rejects a token the provider does not accept with 401 INVALID_PROVIDER_TOKEN (T-03)', async () => {
    await expectProblem(
      authService.login({ provider: 'google', token: 'expired-token' }),
      HttpStatus.UNAUTHORIZED,
      'INVALID_PROVIDER_TOKEN',
    );
  });

  it.each([
    ['an unknown provider', { provider: 'facebook', token: 'abc' }],
    ['a missing token', { provider: 'github' }],
    ['a blank token', { provider: 'github', token: '   ' }],
    ['a missing body', undefined],
  ])(
    'rejects %s with 400 VALIDATION_ERROR before calling the provider',
    async (_label, body) => {
      await expectProblem(
        authService.login(body as never),
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
      );
      expect(verifier.calls).toHaveLength(0);
    },
  );

  it('works with the development stub verifier', async () => {
    const service = new AuthService(
      authTokenService,
      walletService,
      new StubProviderVerifier(),
    );

    const first = await service.login({
      provider: 'github',
      token: 'gho_user_1',
    });
    const again = await service.login({
      provider: 'github',
      token: 'gho_user_1',
    });
    expect(again.userId).toBe(first.userId);
    expect(again.isNewUser).toBe(false);

    await expectProblem(
      service.login({ provider: 'google', token: 'invalid_token' }),
      HttpStatus.UNAUTHORIZED,
      'INVALID_PROVIDER_TOKEN',
    );
  });
});
