import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import { InMemoryMessagesRepository } from './messages.repository';
import { MessagesService } from './messages.service';

describe('MessagesService (US-20 / #129)', () => {
  function setup() {
    const mockBooking = {
      id: 'bkg-1',
      lessonId: 'lsn-1',
      pupilId: 'pupil-1',
      educatorId: 'educator-1',
      startsAt: '2027-01-10T10:00:00.000Z',
      endsAt: '2027-01-10T11:00:00.000Z',
      tokenCost: 10,
      status: 'CONFIRMED' as const,
      meetingLink: null,
      disputeDeadline: null,
    };
    const bookingsService = {
      getBooking: jest.fn((userId: string, bookingId: string) => {
        if (bookingId !== 'bkg-1')
          throw new ProblemException(
            404,
            'Not Found',
            'NOT_FOUND',
            'Booking not found',
          );
        if (userId !== 'pupil-1' && userId !== 'educator-1')
          throw new ProblemException(
            403,
            'Forbidden',
            'FORBIDDEN',
            'Only participants may access booking',
          );
        return mockBooking;
      }),
    } as unknown as BookingsService;
    return {
      service: new MessagesService(
        bookingsService,
        new InMemoryMessagesRepository(),
      ),
    };
  }
  it('returns latest messages oldest first, enforces limit 1..100 (default 20), and checks trimmed length', async () => {
    const { service } = setup();
    for (let i = 1; i <= 25; i += 1)
      await service.sendMessage('pupil-1', 'bkg-1', { text: `Msg ${i}` });
    const defaulted = await service.listMessages('pupil-1', 'bkg-1');
    expect(defaulted).toHaveLength(20);
    expect(defaulted[0].text).toBe('Msg 6');
    expect(defaulted[19].text).toBe('Msg 25');
    expect(
      (await service.listMessages('educator-1', 'bkg-1', 1)).map((m) => m.text),
    ).toEqual(['Msg 25']);
    expect(
      (
        await service.sendMessage('pupil-1', 'bkg-1', {
          text: `  ${'a'.repeat(2000)}  `,
        })
      ).text,
    ).toHaveLength(2000);
    await expect(service.listMessages('pupil-1', 'bkg-1', 0)).rejects.toThrow(
      ProblemException,
    );
    await expect(service.listMessages('pupil-1', 'bkg-1', 101)).rejects.toThrow(
      ProblemException,
    );
  });
  it('rejects non-participants, missing bookings, and invalid payloads', async () => {
    const { service } = setup();
    await expect(
      service.sendMessage('outsider-1', 'bkg-1', { text: 'hi' }),
    ).rejects.toThrow(ProblemException);
    await expect(service.listMessages('outsider-1', 'bkg-1')).rejects.toThrow(
      ProblemException,
    );
    await expect(
      service.listMessages('pupil-1', 'missing-bkg'),
    ).rejects.toThrow(ProblemException);
    await expect(
      service.sendMessage('pupil-1', 'bkg-1', { text: '   ' }),
    ).rejects.toThrow(ProblemException);
    await expect(
      service.sendMessage('pupil-1', 'bkg-1', { text: 'a'.repeat(2001) }),
    ).rejects.toThrow(ProblemException);
  });
});
