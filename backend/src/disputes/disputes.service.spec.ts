import { HttpStatus } from '@nestjs/common';
import { InMemoryAuditLogRepository } from '../audit/audit.repository';
import { AuditService } from '../audit/audit.service';
import { BookingsService } from '../bookings/bookings.service';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { InMemoryDisputesRepository } from './disputes.repository';
import { DisputesService } from './disputes.service';

describe('DisputesService (US-13 & US-14 / T-23, T-24, T-31, T-32)', () => {
  let lessonsService: LessonsService;
  let ledgerStore: LedgerStore;
  let walletService: WalletService;
  let bookingsService: BookingsService;
  let auditService: AuditService;
  let disputesRepo: InMemoryDisputesRepository;
  let disputesService: DisputesService;

  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const outsiderId = 'outsider-1';
  // 1-hour lesson: 10:00 -> 11:00; disputeDeadline = 2099-12-21T11:00:00.000Z
  const slotStart = '2099-12-20T10:00:00.000Z';
  const beforeStart = new Date('2099-12-20T09:59:59.000Z');
  const exactStart = new Date('2099-12-20T10:00:00.000Z');
  const exactDeadline = new Date('2099-12-21T11:00:00.000Z');
  const afterDeadline = new Date('2099-12-21T11:00:01.000Z');

  beforeEach(async () => {
    lessonsService = new LessonsService();
    ledgerStore = new LedgerStore();
    walletService = new WalletService(ledgerStore);
    bookingsService = new BookingsService(lessonsService, walletService);
    auditService = new AuditService(new InMemoryAuditLogRepository());
    disputesRepo = new InMemoryDisputesRepository();
    disputesService = new DisputesService(
      bookingsService,
      disputesRepo,
      auditService,
    );

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId,
      subject: 'Linear Algebra',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 6,
    });
    await walletService.grantWelcomeBalance(pupilId, 20);
  });

  async function createConfirmedBooking() {
    const booking = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });
    return bookingsService.confirmBooking(educatorId, booking.id);
  }

  it('opens a dispute up to and including disputeDeadline, keeps tokens held, and stops auto-completion (T-23, T-24)', async () => {
    const confirmed = await createConfirmedBooking();

    const dispute = await disputesService.openDispute(
      pupilId,
      confirmed.id,
      {
        reason: 'EDUCATOR_ABSENT',
        details: '  Educator did not join the meeting  ',
      },
      exactDeadline,
    );

    expect(dispute).toMatchObject({
      bookingId: confirmed.id,
      reason: 'EDUCATOR_ABSENT',
      status: 'OPEN',
      details: 'Educator did not join the meeting',
      resolution: null,
      resolvedAt: null,
    });
    expect((await disputesRepo.findByBookingId(confirmed.id))?.id).toBe(
      dispute.id,
    );
    expect(await disputesRepo.list({ limit: 100 })).toHaveLength(1);

    // Booking is DISPUTED and tokens stay held in escrow
    expect(
      (await bookingsService.getBooking(pupilId, confirmed.id)).status,
    ).toBe('DISPUTED');
    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 14,
      heldTokens: 6,
    });

    // Running auto-completion after the deadline must NOT complete or pay the educator (T-24)
    const run = await bookingsService.completeDueBookings(
      new Date('2099-12-25T00:00:00.000Z'),
    );
    expect(run.completed).toEqual([]);
    expect(
      (await bookingsService.getBooking(pupilId, confirmed.id)).status,
    ).toBe('DISPUTED');
    expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(0);
    expect((await walletService.getBalance(pupilId)).heldTokens).toBe(6);
  });

  it('rejects disputes opened before the lesson starts with 409 INVALID_STATUS_TRANSITION', async () => {
    const confirmed = await createConfirmedBooking();

    await expect(
      disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'EDUCATOR_ABSENT' },
        beforeStart,
      ),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });

    // Booking stays CONFIRMED so it can still be cancelled before start
    expect(
      (await bookingsService.getBooking(pupilId, confirmed.id)).status,
    ).toBe('CONFIRMED');

    // At exact start time, opening a dispute is allowed
    const dispute = await disputesService.openDispute(
      pupilId,
      confirmed.id,
      { reason: 'EDUCATOR_ABSENT' },
      exactStart,
    );
    expect(dispute.status).toBe('OPEN');
  });

  it('rejects disputes submitted after disputeDeadline with 409 DISPUTE_WINDOW_CLOSED (T-23)', async () => {
    const confirmed = await createConfirmedBooking();

    await expect(
      disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'LESSON_NOT_DELIVERED' },
        afterDeadline,
      ),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'DISPUTE_WINDOW_CLOSED',
      },
    });
  });

  it('names the configured window when a dispute comes too late (#219)', async () => {
    process.env.DISPUTE_WINDOW_HOURS = '2';
    try {
      bookingsService = new BookingsService(lessonsService, walletService);
      disputesService = new DisputesService(bookingsService, disputesRepo);
      const confirmed = await createConfirmedBooking();
      expect(confirmed.disputeDeadline).toBe('2099-12-20T13:00:00.000Z');

      await expect(
        disputesService.openDispute(
          pupilId,
          confirmed.id,
          { reason: 'LESSON_NOT_DELIVERED' },
          new Date('2099-12-20T13:00:01.000Z'),
        ),
      ).rejects.toMatchObject({
        problem: {
          code: 'DISPUTE_WINDOW_CLOSED',
          detail: 'The 2-hour dispute window has closed',
        },
      });
    } finally {
      delete process.env.DISPUTE_WINDOW_HOURS;
    }
  });

  it('rejects a late dispute with 409 DISPUTE_WINDOW_CLOSED if completion already won (BR-13)', async () => {
    const confirmed = await createConfirmedBooking();
    await bookingsService.completeDueBookings(afterDeadline);

    await expect(
      disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'OTHER' },
        exactDeadline,
      ),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'DISPUTE_WINDOW_CLOSED',
      },
    });
  });

  it('serializes concurrent dispute and auto-completion so only one wins (BR-13)', async () => {
    const confirmed = await createConfirmedBooking();

    const [disputeOutcome, completionOutcome] = await Promise.allSettled([
      disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'EDUCATOR_ABSENT' },
        exactDeadline,
      ),
      bookingsService.completeDueBookings(afterDeadline),
    ]);

    expect(disputeOutcome.status).toBe('fulfilled');
    expect(completionOutcome.status).toBe('fulfilled');
    if (completionOutcome.status === 'fulfilled') {
      expect(completionOutcome.value.completed).toHaveLength(0);
    }
    expect(
      (await bookingsService.getBooking(pupilId, confirmed.id)).status,
    ).toBe('DISPUTED');
    expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(0);
  });

  it('rejects duplicate disputes, non-confirmed bookings, non-pupils, unknown bookings, and bad payloads', async () => {
    const pending = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    await expect(
      disputesService.openDispute(pupilId, pending.id, { reason: 'OTHER' }),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });

    const confirmed = await bookingsService.confirmBooking(
      educatorId,
      pending.id,
    );

    // Educator and outsider cannot open a dispute
    for (const actor of [educatorId, outsiderId]) {
      await expect(
        disputesService.openDispute(
          actor,
          confirmed.id,
          { reason: 'OTHER' },
          exactDeadline,
        ),
      ).rejects.toMatchObject({
        problem: { status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
      });
    }

    // Unknown booking -> 404
    await expect(
      disputesService.openDispute(pupilId, 'bkg-missing', { reason: 'OTHER' }),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
    });

    // Invalid body / reason / details -> 400
    for (const badBody of [
      null,
      {},
      { reason: 'INVALID' },
      { reason: 'OTHER', details: 42 },
    ]) {
      await expect(
        disputesService.openDispute(
          pupilId,
          confirmed.id,
          badBody as unknown as { reason?: unknown; details?: unknown },
        ),
      ).rejects.toMatchObject({
        problem: { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
      });
    }

    // Duplicate dispute -> 409 DISPUTE_ALREADY_EXISTS
    await disputesService.openDispute(
      pupilId,
      confirmed.id,
      { reason: 'OTHER' },
      exactDeadline,
    );
    await expect(
      disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'OTHER' },
        exactDeadline,
      ),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.CONFLICT, code: 'DISPUTE_ALREADY_EXISTS' },
    });
  });

  describe('US-14 admin dispute resolution (T-31, T-32)', () => {
    it.each([
      ['RESOLVED_REFUND', 'ESCROW_REFUND'],
      ['RESOLVED_RELEASE', 'ESCROW_RELEASE'],
      ['NO_SHOW', 'ESCROW_REFUND'],
    ] as const)(
      'records the %s ledger entry as created by ADMIN',
      async (decision, type) => {
        const confirmed = await createConfirmedBooking();
        const opened = await disputesService.openDispute(
          pupilId,
          confirmed.id,
          { reason: 'OTHER' },
          exactStart,
        );
        const recordTransaction = jest.spyOn(ledgerStore, 'recordTransaction');

        await disputesService.resolveDispute('adm-1', opened.id, { decision });

        expect(recordTransaction).toHaveBeenCalledTimes(1);
        expect(recordTransaction).toHaveBeenCalledWith(
          expect.objectContaining({
            type,
            bookingId: confirmed.id,
            createdBy: 'ADMIN',
          }),
        );
      },
    );

    it('resolves RESOLVED_REFUND by refunding the pupil, cancelling booking, and logging audit', async () => {
      const confirmed = await createConfirmedBooking();
      const opened = await disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'LESSON_NOT_DELIVERED' },
        exactStart,
      );

      const resolved = await disputesService.resolveDispute(
        'adm-1',
        opened.id,
        {
          decision: 'RESOLVED_REFUND',
          note: '  Refund approved  ',
        },
      );

      expect(resolved).toMatchObject({
        id: opened.id,
        status: 'RESOLVED_REFUND',
        resolution: { decision: 'RESOLVED_REFUND', note: 'Refund approved' },
      });
      expect(resolved.resolvedAt).toBeTruthy();
      expect(
        (await bookingsService.getBooking(pupilId, confirmed.id)).status,
      ).toBe('CANCELLED');
      expect(await walletService.getBalance(pupilId)).toEqual({
        userId: pupilId,
        tokenBalance: 20,
        heldTokens: 0,
      });
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(0);
      expect(await auditService.listAll()).toHaveLength(1);
      expect((await auditService.listAll())[0]).toMatchObject({
        action: 'DISPUTE_RESOLVED',
        actorType: 'ADMIN',
        actorId: 'adm-1',
        targetType: 'DISPUTE',
        targetId: opened.id,
      });
    });

    it('resolves RESOLVED_RELEASE by paying the educator, completing booking, and logging audit', async () => {
      const confirmed = await createConfirmedBooking();
      const opened = await disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'OTHER' },
        exactStart,
      );

      const resolved = await disputesService.resolveDispute(
        'adm-1',
        opened.id,
        {
          decision: 'RESOLVED_RELEASE',
        },
      );

      expect(resolved.status).toBe('RESOLVED_RELEASE');
      expect(resolved.resolution).toEqual({ decision: 'RESOLVED_RELEASE' });
      expect(
        (await bookingsService.getBooking(pupilId, confirmed.id)).status,
      ).toBe('COMPLETED');
      expect(await walletService.getBalance(pupilId)).toEqual({
        userId: pupilId,
        tokenBalance: 14,
        heldTokens: 0,
      });
      expect(await walletService.getBalance(educatorId)).toEqual({
        userId: educatorId,
        tokenBalance: 6,
        heldTokens: 0,
      });
      expect(await auditService.listAll()).toHaveLength(1);
    });

    it('resolves NO_SHOW by refunding the pupil, setting booking NO_SHOW, and dispute RESOLVED_REFUND', async () => {
      const confirmed = await createConfirmedBooking();
      const opened = await disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'EDUCATOR_ABSENT' },
        exactStart,
      );

      const resolved = await disputesService.resolveDispute(
        'adm-1',
        opened.id,
        {
          decision: 'NO_SHOW',
          note: 'Educator did not attend',
        },
      );

      expect(resolved.status).toBe('RESOLVED_REFUND');
      expect(resolved.resolution).toEqual({
        decision: 'NO_SHOW',
        note: 'Educator did not attend',
      });
      expect(
        (await bookingsService.getBooking(pupilId, confirmed.id)).status,
      ).toBe('NO_SHOW');
      expect(await walletService.getBalance(pupilId)).toEqual({
        userId: pupilId,
        tokenBalance: 20,
        heldTokens: 0,
      });
    });

    it('serializes concurrent resolution attempts and rejects already resolved disputes with 409', async () => {
      const confirmed = await createConfirmedBooking();
      const opened = await disputesService.openDispute(
        pupilId,
        confirmed.id,
        { reason: 'EDUCATOR_ABSENT' },
        exactStart,
      );

      const results = await Promise.allSettled([
        disputesService.resolveDispute('adm-1', opened.id, {
          decision: 'RESOLVED_REFUND',
        }),
        disputesService.resolveDispute('adm-2', opened.id, {
          decision: 'RESOLVED_RELEASE',
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toMatchObject({
        problem: {
          status: HttpStatus.CONFLICT,
          code: 'DISPUTE_ALREADY_RESOLVED',
        },
      });
      expect(await auditService.listAll()).toHaveLength(1);
    });

    it('lists disputes oldest first and validates bad payloads and unknown IDs', async () => {
      const b1 = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-20T10:00:00.000Z',
      });
      const b2 = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-21T10:00:00.000Z',
      });
      await bookingsService.confirmBooking(educatorId, b1.id);
      await bookingsService.confirmBooking(educatorId, b2.id);

      const d2 = await disputesService.openDispute(
        pupilId,
        b2.id,
        { reason: 'OTHER' },
        new Date('2099-12-21T10:00:00.000Z'),
      );
      const d1 = await disputesService.openDispute(
        pupilId,
        b1.id,
        { reason: 'OTHER' },
        new Date('2099-12-20T10:00:00.000Z'),
      );

      expect((await disputesService.listDisputes()).map((d) => d.id)).toEqual([
        d1.id,
        d2.id,
      ]);

      await expect(
        disputesService.resolveDispute('adm-1', 'dsp-missing', {
          decision: 'RESOLVED_REFUND',
        }),
      ).rejects.toMatchObject({
        problem: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
      });

      for (const badBody of [
        null,
        {},
        { decision: 'INVALID' },
        { decision: 'RESOLVED_REFUND', note: 123 },
        { decision: 'RESOLVED_REFUND', note: 'x'.repeat(1001) },
      ]) {
        await expect(
          disputesService.resolveDispute(
            'adm-1',
            d1.id,
            badBody as unknown as { decision?: unknown; note?: unknown },
          ),
        ).rejects.toMatchObject({
          problem: { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
        });
      }
    });
  });
});
