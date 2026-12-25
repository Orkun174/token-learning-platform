import { randomUUID } from 'node:crypto';
import type { UserRole } from '../common/auth/auth-token.service';
import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import type { AuthProvider, ProviderIdentity } from '../auth/provider-verifier';

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

export const DAYS_OF_WEEK = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

/** A weekly time range, with times as "HH:MM" (US-02). */
export interface AvailabilitySlot {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
}

export interface UserRecord {
  id: string;
  provider: AuthProvider;
  providerSubject: string;
  role: UserRole;
  createdAt: string;
  displayName: string;
  bio: string | null;
  skills: string[];
  interests: string[];
  availability: AvailabilitySlot[];
}

/** The profile fields a user can change; a field that is left out stays as it is. */
export interface ProfileChanges {
  displayName?: string;
  bio?: string;
  skills?: string[];
  interests?: string[];
  availability?: AvailabilitySlot[];
}

/** Users, identified by their OAuth provider and subject (NFR-06, no passwords). */
export interface UsersRepository {
  findByIdentity(identity: ProviderIdentity): Promise<UserRecord | undefined>;
  findById(userId: string): Promise<UserRecord | undefined>;
  /**
   * Creates the user unless one with the same identity exists.
   * `created` is false when another request created it first.
   */
  createIfAbsent(
    identity: ProviderIdentity,
  ): Promise<{ user: UserRecord; created: boolean }>;
  /** Applies the changes and returns the user, or undefined for an unknown id. */
  updateProfile(
    userId: string,
    changes: ProfileChanges,
  ): Promise<UserRecord | undefined>;
  /**
   * The weekly availability of several users in one call (the lesson search,
   * #199). Users without a slot, or unknown ids, are not in the map.
   */
  listAvailability(userIds: string[]): Promise<Map<string, AvailabilitySlot[]>>;
  /** Changes the role of a user (ADMIN_IDENTITIES) and returns the user. */
  setRole(userId: string, role: UserRole): Promise<UserRecord>;
}

function copyUser(user: UserRecord): UserRecord {
  return {
    ...user,
    skills: [...user.skills],
    interests: [...user.interests],
    availability: user.availability.map((slot) => ({ ...slot })),
  };
}

export class InMemoryUsersRepository implements UsersRepository {
  private readonly usersByIdentity = new Map<string, UserRecord>();
  private readonly usersById = new Map<string, UserRecord>();
  private counter = 0;

  findByIdentity(identity: ProviderIdentity): Promise<UserRecord | undefined> {
    const user = this.usersByIdentity.get(this.key(identity));
    return Promise.resolve(user ? copyUser(user) : undefined);
  }

  findById(userId: string): Promise<UserRecord | undefined> {
    const user = this.usersById.get(userId);
    return Promise.resolve(user ? copyUser(user) : undefined);
  }

  createIfAbsent(
    identity: ProviderIdentity,
  ): Promise<{ user: UserRecord; created: boolean }> {
    const key = this.key(identity);
    const existing = this.usersByIdentity.get(key);
    if (existing) {
      return Promise.resolve({ user: copyUser(existing), created: false });
    }
    this.counter += 1;
    const user: UserRecord = {
      id: `usr-${this.counter}`,
      provider: identity.provider,
      providerSubject: identity.subject,
      role: 'USER',
      createdAt: new Date().toISOString(),
      displayName: '',
      bio: null,
      skills: [],
      interests: [],
      availability: [],
    };
    this.usersByIdentity.set(key, user);
    this.usersById.set(user.id, user);
    return Promise.resolve({ user: copyUser(user), created: true });
  }

  updateProfile(
    userId: string,
    changes: ProfileChanges,
  ): Promise<UserRecord | undefined> {
    const user = this.usersById.get(userId);
    if (!user) {
      return Promise.resolve(undefined);
    }
    if (changes.displayName !== undefined) {
      user.displayName = changes.displayName;
    }
    if (changes.bio !== undefined) {
      user.bio = changes.bio;
    }
    if (changes.skills !== undefined) {
      user.skills = [...changes.skills];
    }
    if (changes.interests !== undefined) {
      user.interests = [...changes.interests];
    }
    if (changes.availability !== undefined) {
      // The same order as the PostgreSQL query: week order, then start time.
      user.availability = changes.availability
        .map((slot) => ({ ...slot }))
        .sort(
          (a, b) =>
            DAYS_OF_WEEK.indexOf(a.dayOfWeek) -
              DAYS_OF_WEEK.indexOf(b.dayOfWeek) ||
            a.startTime.localeCompare(b.startTime),
        );
    }
    return Promise.resolve(copyUser(user));
  }

  listAvailability(
    userIds: string[],
  ): Promise<Map<string, AvailabilitySlot[]>> {
    const result = new Map<string, AvailabilitySlot[]>();
    for (const userId of userIds) {
      const slots = this.usersById.get(userId)?.availability ?? [];
      if (slots.length > 0) {
        result.set(
          userId,
          slots.map((slot) => ({ ...slot })),
        );
      }
    }
    return Promise.resolve(result);
  }

  setRole(userId: string, role: UserRole): Promise<UserRecord> {
    const user = this.usersById.get(userId);
    if (!user) {
      return Promise.reject(new Error(`User ${userId} was not found`));
    }
    user.role = role;
    return Promise.resolve(copyUser(user));
  }

  private key(identity: ProviderIdentity): string {
    return `${identity.provider}:${identity.subject}`;
  }
}

/** A PostgreSQL TIME column is read and written as a Date on 1970-01-01 (UTC). */
export function timeToDate(time: string): Date {
  return new Date(`1970-01-01T${time}:00.000Z`);
}

export function dateToTime(date: Date): string {
  return date.toISOString().slice(11, 16);
}

/** Slots come back in week order, then by start time. */
const WITH_AVAILABILITY = {
  availability: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
} satisfies Prisma.UserInclude;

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
      include: WITH_AVAILABILITY,
    });
    return user ? this.toRecord(user) : undefined;
  }

  async findById(userId: string): Promise<UserRecord | undefined> {
    const user = await this.prisma.db.user.findUnique({
      where: { id: userId },
      include: WITH_AVAILABILITY,
    });
    return user ? this.toRecord(user) : undefined;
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

  async updateProfile(
    userId: string,
    changes: ProfileChanges,
  ): Promise<UserRecord | undefined> {
    // One transaction, so a reader never sees the old slots deleted and the
    // new ones not yet written.
    return this.prisma.transaction(async () => {
      const db = this.prisma.db;
      // Locks the user row, so two parallel updates (a double click on Save)
      // run one after the other and cannot both insert their slots.
      const locked = await db.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      if (locked.length === 0) {
        return undefined;
      }
      await db.user.update({
        where: { id: userId },
        data: {
          ...(changes.displayName !== undefined
            ? { displayName: changes.displayName }
            : {}),
          ...(changes.bio !== undefined ? { bio: changes.bio } : {}),
          ...(changes.skills !== undefined ? { skills: changes.skills } : {}),
          ...(changes.interests !== undefined
            ? { interests: changes.interests }
            : {}),
        },
      });
      if (changes.availability !== undefined) {
        await db.availabilitySlot.deleteMany({ where: { userId } });
        await db.availabilitySlot.createMany({
          data: changes.availability.map((slot) => ({
            id: randomUUID(),
            userId,
            dayOfWeek: slot.dayOfWeek,
            startTime: timeToDate(slot.startTime),
            endTime: timeToDate(slot.endTime),
          })),
        });
      }
      return this.findById(userId);
    });
  }

  async listAvailability(
    userIds: string[],
  ): Promise<Map<string, AvailabilitySlot[]>> {
    const result = new Map<string, AvailabilitySlot[]>();
    if (userIds.length === 0) {
      return result;
    }
    const rows = await this.prisma.db.availabilitySlot.findMany({
      where: { userId: { in: userIds } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    for (const row of rows) {
      const slots = result.get(row.userId) ?? [];
      slots.push({
        dayOfWeek: row.dayOfWeek,
        startTime: dateToTime(row.startTime),
        endTime: dateToTime(row.endTime),
      });
      result.set(row.userId, slots);
    }
    return result;
  }

  async setRole(userId: string, role: UserRole): Promise<UserRecord> {
    const user = await this.prisma.db.user.update({
      where: { id: userId },
      data: { role },
      include: WITH_AVAILABILITY,
    });
    return this.toRecord(user);
  }

  private toRecord(user: {
    id: string;
    provider: AuthProvider;
    providerSubject: string;
    role: UserRole;
    createdAt: Date;
    displayName: string;
    bio: string | null;
    skills: string[];
    interests: string[];
    availability: Array<{
      dayOfWeek: DayOfWeek;
      startTime: Date;
      endTime: Date;
    }>;
  }): UserRecord {
    return {
      id: user.id,
      provider: user.provider,
      providerSubject: user.providerSubject,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      displayName: user.displayName,
      bio: user.bio,
      skills: user.skills,
      interests: user.interests,
      availability: user.availability.map((slot) => ({
        dayOfWeek: slot.dayOfWeek,
        startTime: dateToTime(slot.startTime),
        endTime: dateToTime(slot.endTime),
      })),
    };
  }
}
