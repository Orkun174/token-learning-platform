import { HttpStatus } from '@nestjs/common';
import { InMemoryAuditLogRepository } from '../audit/audit.repository';
import { AuditService } from '../audit/audit.service';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { AdminDisputesController } from './admin-disputes.controller';
import { InMemoryDisputesRepository } from './disputes.repository';
import { DisputesService } from './disputes.service';

describe('AdminDisputesController (US-14)', () => {
  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;
  let disputesService: DisputesService;
  let controller: AdminDisputesController;

  const admin = { userId: 'adm-1', role: 'ADMIN' as const };
  const exactStart = new Date('2099-12-20T10:00:00.000Z');

  beforeEach(async () => {
    lessonsService = new LessonsService();
    walletService = new WalletService(new LedgerStore());
    bookingsService = new BookingsService(lessonsService, walletService);
    const auditService = new AuditService(new InMemoryAuditLogRepository());
    disputesService = new DisputesService(
      bookingsService,
      new InMemoryDisputesRepository(),
      auditService,
    );
    controller = new AdminDisputesController(disputesService);

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId: 'edu-1',
      subject: 'Algorithms',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 5,
    });
    await walletService.grantWelcomeBalance('pupil-1', 20);
  });

  it('lists disputes with optional status/limit and resolves a dispute', async () => {
    const booking = await bookingsService.createBooking('pupil-1', {
      lessonId: 'lsn-1',
      startsAt: '2099-12-20T10:00:00.000Z',
    });
    await bookingsService.confirmBooking('edu-1', booking.id);
    const opened = await disputesService.openDispute(
      'pupil-1',
      booking.id,
      { reason: 'EDUCATOR_ABSENT' },
      exactStart,
    );

    expect(await controller.listDisputes()).toHaveLength(1);
    expect(await controller.listDisputes('   ', '10')).toHaveLength(1);
    expect(await controller.listDisputes('OPEN', '1')).toHaveLength(1);
    expect(await controller.listDisputes('RESOLVED_REFUND')).toEqual([]);

    const resolved = await controller.resolveDispute(admin, opened.id, {
      decision: 'NO_SHOW',
      note: 'Verified absence',
    });
    expect(resolved.status).toBe('RESOLVED_REFUND');
    expect(resolved.resolution).toEqual({
      decision: 'NO_SHOW',
      note: 'Verified absence',
    });
  });

  it('rejects invalid status or limit query params with 400 VALIDATION_ERROR', async () => {
    for (const [status, limit] of [
      ['UNKNOWN', undefined],
      [['OPEN', 'RESOLVED_REFUND'], undefined],
      [undefined, 'abc'],
      [undefined, '0'],
      [undefined, '101'],
    ] as Array<[unknown, unknown]>) {
      try {
        await controller.listDisputes(status, limit);
        fail('Expected ProblemException');
      } catch (err) {
        expect(err).toBeInstanceOf(ProblemException);
        expect((err as ProblemException).problem).toMatchObject({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
        });
      }
    }
  });
});
