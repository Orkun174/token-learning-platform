import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AuthTokenService, UserRole } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import { WalletService } from '../wallet/wallet.service';

export type AuthProvider = 'google' | 'github';

export interface LoginRequestDto {
  provider?: unknown;
  token?: unknown;
}

/** Matches `components.schemas.AuthSession` in openapi.yaml. */
export interface AuthSession {
  accessToken: string;
  userId: string;
  role: UserRole;
  isNewUser: boolean;
}

interface UserRecord {
  id: string;
  provider: AuthProvider;
  providerSubject: string;
  role: UserRole;
  createdAt: string;
}

const VALID_PROVIDERS: ReadonlySet<string> = new Set(['google', 'github']);

@Injectable()
export class AuthService {
  private readonly usersByIdentity = new Map<string, UserRecord>();
  private userCounter = 0;

  constructor(
    private readonly authTokenService: AuthTokenService,
    private readonly walletService: WalletService,
  ) {}

  /**
   * US-01 / US-03 (T-06, T-07): Sign in with an OAuth provider token and grant
   * a one-time WELCOME_GRANT on first sign-in.
   */
  login(body: LoginRequestDto): AuthSession {
    if (
      !body ||
      typeof body.provider !== 'string' ||
      !VALID_PROVIDERS.has(body.provider) ||
      typeof body.token !== 'string' ||
      body.token.trim().length === 0
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'provider must be google or github and token must be a non-empty string',
      );
    }

    const provider = body.provider as AuthProvider;
    const token = body.token.trim();

    // OAuth provider verification stub (ADR-06): reject explicitly invalid tokens.
    if (token === 'invalid' || token.startsWith('invalid_')) {
      throw new ProblemException(
        HttpStatus.UNAUTHORIZED,
        'Invalid provider token',
        'INVALID_PROVIDER_TOKEN',
        'The OAuth provider token is invalid or expired',
      );
    }

    const providerSubject = this.resolveProviderSubject(provider, token);
    const identityKey = `${provider}:${providerSubject}`;
    let user = this.usersByIdentity.get(identityKey);
    let isNewUser = false;

    if (!user) {
      this.userCounter += 1;
      user = {
        id: `usr-${this.userCounter}`,
        provider,
        providerSubject,
        role: 'USER',
        createdAt: new Date().toISOString(),
      };
      this.usersByIdentity.set(identityKey, user);
      const grant = this.walletService.grantWelcomeBalance(user.id);
      isNewUser = grant.granted;
    }

    const accessToken = this.authTokenService.sign({
      userId: user.id,
      role: user.role,
    });

    return {
      accessToken,
      userId: user.id,
      role: user.role,
      isNewUser,
    };
  }

  private resolveProviderSubject(
    provider: AuthProvider,
    token: string,
  ): string {
    return createHash('sha256')
      .update(`${provider}:${token}`)
      .digest('hex')
      .slice(0, 16);
  }
}
