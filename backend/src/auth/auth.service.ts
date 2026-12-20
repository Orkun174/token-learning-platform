import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { AuthTokenService, UserRole } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import {
  InMemoryUnitOfWork,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../database/unit-of-work';
import { WalletService } from '../wallet/wallet.service';
import { ADMIN_IDENTITIES, identityKey } from './admin-identities';
import { AuthProvider, ProviderVerifier } from './provider-verifier';
import {
  InMemoryUsersRepository,
  USERS_REPOSITORY,
  type UsersRepository,
} from '../users/users.repository';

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

const VALID_PROVIDERS: ReadonlySet<string> = new Set(['google', 'github']);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly usersRepo: UsersRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly adminIdentities: ReadonlySet<string>;

  constructor(
    private readonly authTokenService: AuthTokenService,
    private readonly walletService: WalletService,
    private readonly providerVerifier: ProviderVerifier,
    @Optional() @Inject(USERS_REPOSITORY) usersRepo?: UsersRepository,
    @Optional() @Inject(UNIT_OF_WORK) unitOfWork?: UnitOfWork,
    @Optional()
    @Inject(ADMIN_IDENTITIES)
    adminIdentities?: ReadonlySet<string>,
  ) {
    this.usersRepo = usersRepo ?? new InMemoryUsersRepository();
    this.unitOfWork = unitOfWork ?? new InMemoryUnitOfWork();
    this.adminIdentities = adminIdentities ?? new Set();
  }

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

    // The user, their wallet and the welcome grant are saved together. A
    // parallel first sign-in of the same account finds the user created by
    // the other request, and `welcome:{userId}` stops a second grant (US-03).
    let user = await this.usersRepo.findByIdentity(identity);
    let isNewUser = false;

    if (!user) {
      const result = await this.unitOfWork.run(async () => {
        const { user: saved, created } =
          await this.usersRepo.createIfAbsent(identity);
        if (!created) {
          return { saved, granted: false };
        }
        const grant = await this.walletService.grantWelcomeBalance(saved.id);
        return { saved, granted: grant.granted };
      });
      user = result.saved;
      isNewUser = result.granted;
    }

    // ADMIN_IDENTITIES: a listed account becomes an administrator when it
    // signs in, also after the database was reset.
    if (
      user.role !== 'ADMIN' &&
      this.adminIdentities.has(identityKey(identity))
    ) {
      user = await this.usersRepo.setRole(user.id, 'ADMIN');
      this.logger.log(
        `User ${user.id} was given the ADMIN role (ADMIN_IDENTITIES)`,
      );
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
