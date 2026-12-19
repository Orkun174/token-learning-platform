import { randomUUID } from 'node:crypto';
import type { UserRole } from '../common/auth/auth-token.service';
import { PrismaService } from '../database/prisma.service';
import type { AuthProvider, ProviderIdentity } from './provider-verifier';

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

export interface UserRecord {
  id: string;
  provider: AuthProvider;
  providerSubject: string;
  role: UserRole;
  createdAt: string;
}

/** Users, identified by their OAuth provider and subject (NFR-06, no passwords). */
export interface UsersRepository {
  findByIdentity(identity: ProviderIdentity): Promise<UserRecord | undefined>;
  /**
   * Creates the user unless one with the same identity exists.
   * `created` is false when another request created it first.
   */
  createIfAbsent(
    identity: ProviderIdentity,
  ): Promise<{ user: UserRecord; created: boolean }>;
}

export class InMemoryUsersRepository implements UsersRepository {
  private readonly usersByIdentity = new Map<string, UserRecord>();
  private counter = 0;

  findByIdentity(identity: ProviderIdentity): Promise<UserRecord | undefined> {
    const user = this.usersByIdentity.get(this.key(identity));
    return Promise.resolve(user ? { ...user } : undefined);
  }

  createIfAbsent(
    identity: ProviderIdentity,
  ): Promise<{ user: UserRecord; created: boolean }> {
    const key = this.key(identity);
    const existing = this.usersByIdentity.get(key);
    if (existing) {
      return Promise.resolve({ user: { ...existing }, created: false });
    }
    this.counter += 1;
    const user: UserRecord = {
      id: `usr-${this.counter}`,
      provider: identity.provider,
      providerSubject: identity.subject,
      role: 'USER',
      createdAt: new Date().toISOString(),
    };
    this.usersByIdentity.set(key, user);
    return Promise.resolve({ user: { ...user }, created: true });
  }

  private key(identity: ProviderIdentity): string {
    return `${identity.provider}:${identity.subject}`;
  }
}

export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdentity(
    identity: ProviderIdentity,
  ): Promise<UserRecord | undefined> {
    const user = await this.prisma.db.user.findUnique({
      where: {
        provider_providerSubject: {
          provider: identity.provider,
          providerSubject: identity.subject,
        },
      },
    });
    return user
      ? {
          id: user.id,
          provider: user.provider,
          providerSubject: user.providerSubject,
          role: user.role,
          createdAt: user.createdAt.toISOString(),
        }
      : undefined;
  }

  async createIfAbsent(
    identity: ProviderIdentity,
  ): Promise<{ user: UserRecord; created: boolean }> {
    // ON CONFLICT DO NOTHING: a parallel first sign-in of the same account
    // inserts nothing instead of failing the open transaction.
    const inserted = await this.prisma.db.$queryRaw<Array<{ id: string }>>`
      INSERT INTO users (id, provider, provider_subject)
      VALUES (${randomUUID()}, ${identity.provider}::"AuthProvider", ${identity.subject})
      ON CONFLICT (provider, provider_subject) DO NOTHING
      RETURNING id`;
    const user = await this.findByIdentity(identity);
    return { user: user!, created: inserted.length > 0 };
  }
}
