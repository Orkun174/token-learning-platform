import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthTokenService, UserRole } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import { WalletService } from '../wallet/wallet.service';
import { AuthProvider, ProviderVerifier } from './provider-verifier';

export type { AuthProvider } from './provider-verifier';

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
    private readonly providerVerifier: ProviderVerifier,
  ) {}

  /**
   * US-01 (T-01, T-02) and US-03: verify the OAuth provider token with the
   * provider, create the user on first sign-in, grant the one-time
   * WELCOME_GRANT and return a session.
   */
  async login(body: LoginRequestDto): Promise<AuthSession> {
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
    const identity = await this.providerVerifier.verify(
      provider,
      body.token.trim(),
    );

    // The lookup and the insert run without an await in between, so two
    // parallel first sign-ins of the same account cannot create two users.
    const identityKey = `${identity.provider}:${identity.subject}`;
    let user = this.usersByIdentity.get(identityKey);
    let isNewUser = false;

    if (!user) {
      this.userCounter += 1;
      user = {
        id: `usr-${this.userCounter}`,
        provider: identity.provider,
        providerSubject: identity.subject,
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
}
