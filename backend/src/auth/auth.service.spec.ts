import { HttpStatus } from '@nestjs/common';
import { AuthTokenService } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import { LedgerStore } from '../wallet/ledger.store';
import {
  DEFAULT_WELCOME_GRANT_TOKENS,
  WalletService,
} from '../wallet/wallet.service';
import { AuthService } from './auth.service';

describe('AuthService (US-03 welcome grant)', () => {
  let authTokenService: AuthTokenService;
  let walletService: WalletService;
  let authService: AuthService;

  beforeEach(() => {
    authTokenService = new AuthTokenService();
    walletService = new WalletService(new LedgerStore());
    authService = new AuthService(authTokenService, walletService);
  });

  it('grants WELCOME_GRANT on first sign-in and not on repeated sign-ins (T-06, T-07)', () => {
    const first = authService.login({
      provider: 'github',
      token: 'gho_valid_user_1',
    });
    expect(first.isNewUser).toBe(true);
    expect(first.role).toBe('USER');
    expect(authTokenService.verify(first.accessToken)).toEqual({
      userId: first.userId,
      role: 'USER',
    });
    expect(walletService.getBalance(first.userId)).toEqual({
      userId: first.userId,
      tokenBalance: DEFAULT_WELCOME_GRANT_TOKENS,
      heldTokens: 0,
    });

    const second = authService.login({
      provider: 'github',
      token: 'gho_valid_user_1',
    });
    expect(second.userId).toBe(first.userId);
    expect(second.isNewUser).toBe(false);
    expect(walletService.getBalance(first.userId).tokenBalance).toBe(
      DEFAULT_WELCOME_GRANT_TOKENS,
    );
    expect(walletService.listTransactions(first.userId)).toHaveLength(1);
  });

  it('rejects invalid provider token with 401 INVALID_PROVIDER_TOKEN', () => {
    try {
      authService.login({ provider: 'google', token: 'invalid_token' });
      fail('Expected ProblemException');
    } catch (err) {
      expect(err).toBeInstanceOf(ProblemException);
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.UNAUTHORIZED,
        code: 'INVALID_PROVIDER_TOKEN',
      });
    }
  });

  it('rejects malformed login payload with 400 VALIDATION_ERROR', () => {
    try {
      authService.login({ provider: 'facebook', token: 'abc' });
      fail('Expected ProblemException');
    } catch (err) {
      expect(err).toBeInstanceOf(ProblemException);
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
      });
    }
  });
});
