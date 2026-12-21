import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import type { Booking, BookingStatus } from './bookings.types';

export const BOOKINGS_REPOSITORY = Symbol('BOOKINGS_REPOSITORY');

/** Statuses that keep an educator's time slot taken. */
export const ACTIVE_SLOT_STATUSES: readonly BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'DISPUTED',
];

export interface BookingsRepository {
  /**
   * Saves a new booking. Returns undefined when the database already has an
   * active booking of the educator at the same start time (SLOT_UNAVAILABLE).
   */
  create(booking: Omit<Booking, 'id'>): Promise<Booking | undefined>;
  findById(bookingId: string): Promise<Booking | undefined>;
  /**
   * Reads the booking and, with PostgreSQL, locks its row until the open
   * transaction ends (`SELECT ... FOR UPDATE`), so two requests that change
   * the same booking run one after the other (BR-13).
   */
  findByIdForUpdate(bookingId: string): Promise<Booking | undefined>;
  update(booking: Booking): Promise<Booking>;
  /** Bookings of a pupil or educator, latest start first. */
  listForUser(userId: string, status?: BookingStatus): Promise<Booking[]>;
  /** Non-cancelled bookings of the pair whose start lies strictly within `windowMs` of `startsAt`. */
  countRepeatBookings(
    pupilId: string,
    educatorId: string,
    startsAt: Date,
    windowMs: number,
  ): Promise<number>;
  hasActiveOverlap(
    educatorId: string,
    startsAt: Date,
    endsAt: Date,
  ): Promise<boolean>;
  /** CONFIRMED bookings whose dispute deadline is at or before `now` (US-12). */
  listDueForCompletion(now: Date): Promise<string[]>;
}

export class InMemoryBookingsRepository implements BookingsRepository {
  private readonly bookingsById = new Map<string, Booking>();
  private counter = 0;

  create(input: Omit<Booking, 'id'>): Promise<Booking | undefined> {
    this.counter += 1;
    const booking: Booking = { id: `bkg-${this.counter}`, ...input };
    this.bookingsById.set(booking.id, booking);
    return Promise.resolve({ ...booking });
  }

  findById(bookingId: string): Promise<Booking | undefined> {
    const booking = this.bookingsById.get(bookingId);
    return Promise.resolve(booking ? { ...booking } : undefined);
  }

  findByIdForUpdate(bookingId: string): Promise<Booking | undefined> {
    return this.findById(bookingId);
  }

  update(booking: Booking): Promise<Booking> {
    this.bookingsById.set(booking.id, { ...booking });
    return Promise.resolve({ ...booking });
  }

  listForUser(userId: string, status?: BookingStatus): Promise<Booking[]> {
    const matches = [...this.bookingsById.values()]
      .filter(
        (b) =>
          (b.pupilId === userId || b.educatorId === userId) &&
          (status === undefined || b.status === status),
      )
      .map((b) => ({ ...b }));
    matches.sort((a, b) => {
      const startDiff = Date.parse(b.startsAt) - Date.parse(a.startsAt);
      return startDiff !== 0 ? startDiff : b.id.localeCompare(a.id);
    });
    return Promise.resolve(matches);
  }

  countRepeatBookings(
    pupilId: string,
    educatorId: string,
    startsAt: Date,
    windowMs: number,
  ): Promise<number> {
    let count = 0;
    for (const existing of this.bookingsById.values()) {
      if (
        existing.pupilId === pupilId &&
        existing.educatorId === educatorId &&
        existing.status !== 'CANCELLED' &&
        Math.abs(Date.parse(existing.startsAt) - startsAt.getTime()) < windowMs
      ) {
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  hasActiveOverlap(
    educatorId: string,
    startsAt: Date,
    endsAt: Date,
  ): Promise<boolean> {
    for (const existing of this.bookingsById.values()) {
      if (
        existing.educatorId === educatorId &&
        ACTIVE_SLOT_STATUSES.includes(existing.status) &&
        startsAt.getTime() < Date.parse(existing.endsAt) &&
        endsAt.getTime() > Date.parse(existing.startsAt)
      ) {
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }

  listDueForCompletion(now: Date): Promise<string[]> {
    return Promise.resolve(
      [...this.bookingsById.values()]
        .filter(
          (b) =>
            b.status === 'CONFIRMED' &&
            b.disputeDeadline !== null &&
            Date.parse(b.disputeDeadline) <= now.getTime(),
        )
        .map((b) => b.id),
    );
  }
}

type BookingRow = {
  id: string;
  lessonId: string;
  pupilId: string;
  educatorId: string;
  startsAt: Date;
  endsAt: Date;
  tokenCost: number;
  status: string;
  meetingLink: string | null;
  disputeDeadline: Date | null;
};

function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    lessonId: row.lessonId,
    pupilId: row.pupilId,
    educatorId: row.educatorId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    tokenCost: row.tokenCost,
    status: row.status as BookingStatus,
    meetingLink: row.meetingLink,
    disputeDeadline: row.disputeDeadline
      ? row.disputeDeadline.toISOString()
      : null,
  };
}

export class PrismaBookingsRepository implements BookingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: Omit<Booking, 'id'>): Promise<Booking | undefined> {
    const id = randomUUID();
    // ON CONFLICT DO NOTHING: the partial unique index on active slots turns a
    // race for the same slot into "no row" instead of a failed transaction.
    const inserted = await this.prisma.db.$queryRaw<Array<{ id: string }>>`
      INSERT INTO bookings (id, lesson_id, pupil_id, educator_id, starts_at, ends_at,
                            token_cost, status, meeting_link, dispute_deadline)
      VALUES (${id}, ${input.lessonId}, ${input.pupilId}, ${input.educatorId},
              ${new Date(input.startsAt)}, ${new Date(input.endsAt)}, ${input.tokenCost},
              ${input.status}::"BookingStatus", ${input.meetingLink},
              ${input.disputeDeadline ? new Date(input.disputeDeadline) : null})
      ON CONFLICT DO NOTHING
      RETURNING id`;
    return inserted.length > 0 ? this.findById(id) : undefined;
  }

  async findById(bookingId: string): Promise<Booking | undefined> {
    const row = await this.prisma.db.booking.findUnique({
      where: { id: bookingId },
    });
    return row ? toBooking(row) : undefined;
  }

  async findByIdForUpdate(bookingId: string): Promise<Booking | undefined> {
    await this.prisma.db.$queryRaw`
      SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
    return this.findById(bookingId);
  }

  async update(booking: Booking): Promise<Booking> {
    const row = await this.prisma.db.booking.update({
      where: { id: booking.id },
      data: {
        status: booking.status,
        meetingLink: booking.meetingLink,
        disputeDeadline: booking.disputeDeadline
          ? new Date(booking.disputeDeadline)
          : null,
      },
    });
    return toBooking(row);
  }

  async listForUser(
    userId: string,
    status?: BookingStatus,
  ): Promise<Booking[]> {
    const rows = await this.prisma.db.booking.findMany({
      where: {
        OR: [{ pupilId: userId }, { educatorId: userId }],
        ...(status !== undefined ? { status } : {}),
      },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toBooking);
  }

  countRepeatBookings(
    pupilId: string,
    educatorId: string,
    startsAt: Date,
    windowMs: number,
  ): Promise<number> {
    return this.prisma.db.booking.count({
      where: {
        pupilId,
        educatorId,
        status: { not: 'CANCELLED' },
        startsAt: {
          gt: new Date(startsAt.getTime() - windowMs),
          lt: new Date(startsAt.getTime() + windowMs),
        },
      },
    });
  }

  async hasActiveOverlap(
    educatorId: string,
    startsAt: Date,
    endsAt: Date,
  ): Promise<boolean> {
    const overlapping = await this.prisma.db.booking.findFirst({
      where: {
        educatorId,
        status: { in: [...ACTIVE_SLOT_STATUSES] },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: { id: true },
    });
    return overlapping !== null;
  }

  async listDueForCompletion(now: Date): Promise<string[]> {
    const rows = await this.prisma.db.booking.findMany({
      where: { status: 'CONFIRMED', disputeDeadline: { lte: now } },
      select: { id: true },
      orderBy: { disputeDeadline: 'asc' },
    });
    return rows.map((row) => row.id);
  }
}
