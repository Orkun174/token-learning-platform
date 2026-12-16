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
        if (bookingId !== 'bkg-1') {
          throw new ProblemException(
            404,
            'Not Found',
            'NOT_FOUND',
            'Booking not found',
          );
        }
        if (userId !== 'pupil-1' && userId !== 'educator-1') {
          throw new ProblemException(
            403,
            'Forbidden',
            'FORBIDDEN',
            'Only participants may access booking',
          );
        }
        return mockBooking;
      }),
    } as unknown as BookingsService;
    const repo = new InMemoryMessagesRepository();
    const service = new MessagesService(bookingsService, repo);
    return { service, bookingsService };
  }

  it('stores and lists messages oldest first for participants', () => {
    const { service } = setup();
    const first = service.sendMessage('pupil-1', 'bkg-1', {
      text: '  Hi educator  ',
    });
    const second = service.sendMessage('educator-1', 'bkg-1', {
      text: 'Hello pupil',
    });
    expect(first.text).toBe('Hi educator');
    expect(second.senderId).toBe('educator-1');
    const messages = service.listMessages('pupil-1', 'bkg-1');
    expect(messages.map((m) => m.id)).toEqual([first.id, second.id]);
    expect(service.listMessages('educator-1', 'bkg-1', 1)).toHaveLength(1);
  });

  it('rejects non-participants, missing bookings, and invalid payloads', () => {
    const { service } = setup();
    expect(() =>
      service.sendMessage('outsider-1', 'bkg-1', { text: 'hi' }),
    ).toThrow(ProblemException);
    expect(() => service.listMessages('outsider-1', 'bkg-1')).toThrow(
      ProblemException,
    );
    expect(() => service.listMessages('pupil-1', 'missing-bkg')).toThrow(
      ProblemException,
    );
    expect(() =>
      service.sendMessage('pupil-1', 'bkg-1', { text: '   ' }),
    ).toThrow(ProblemException);
    expect(() =>
      service.sendMessage('pupil-1', 'bkg-1', { text: 'a'.repeat(2001) }),
    ).toThrow(ProblemException);
  });
});
