import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LedgerStore, PLATFORM_WALLET_ID } from './ledger.store';
import { DEFAULT_WELCOME_GRANT_TOKENS, WalletService } from './wallet.service';

describe('WalletService & LedgerStore (US-03, US-04, US-05)', () => {
  let store: LedgerStore;
  let service: WalletService;

  beforeEach(() => {
    store = new LedgerStore();
    service = new WalletService(store);
  });

  it('derives zero balance for a user with no ledger entries (US-04 / T-04)', () => {
    expect(service.getBalance('usr-unknown')).toEqual({
      userId: 'usr-unknown',
      tokenBalance: 0,
      heldTokens: 0,
    });
  });

  it('grants WELCOME_GRANT once from the platform wallet and never grants twice (US-03 / T-06, T-07)', () => {
    const first = service.grantWelcomeBalance('usr-1');
    expect(first.granted).toBe(true);
    expect(first.transaction.type).toBe('WELCOME_GRANT');
    expect(first.transaction.entries).toHaveLength(2);
    expect(
      first.transaction.entries.reduce((sum, e) => sum + e.amount, 0),
    ).toBe(0);
    expect(first.transaction.entries[0].walletId).toBe(PLATFORM_WALLET_ID);
    expect(first.transaction.entries[0].amount).toBe(
      -DEFAULT_WELCOME_GRANT_TOKENS,
    );

    const second = service.grantWelcomeBalance('usr-1');
    expect(second.granted).toBe(false);
    expect(second.transaction.id).toBe(first.transaction.id);

    expect(service.getBalance('usr-1')).toEqual({
      userId: 'usr-1',
      tokenBalance: DEFAULT_WELCOME_GRANT_TOKENS,
      heldTokens: 0,
    });

    const history = service.listTransactions('usr-1');
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      type: 'WELCOME_GRANT',
      amount: DEFAULT_WELCOME_GRANT_TOKENS,
      bookingId: null,
    });
  });

  it('derives tokenBalance and heldTokens after ESCROW_HOLD (US-04 / T-04)', () => {
    service.grantWelcomeBalance('usr-1', 25);
    service.holdEscrow('usr-1', 'bkg-1', 10);

    expect(service.getBalance('usr-1')).toEqual({
      userId: 'usr-1',
      tokenBalance: 15,
      heldTokens: 10,
    });
  });

  it('rejects ESCROW_HOLD when available balance would go negative (BR-02)', () => {
    service.grantWelcomeBalance('usr-1', 5);

    expect(() => service.holdEscrow('usr-1', 'bkg-1', 10)).toThrow(
      ProblemException,
    );
    try {
      service.holdEscrow('usr-1', 'bkg-1', 10);
    } catch (err) {
      const problem = (err as ProblemException).problem;
      expect(problem.status).toBe(HttpStatus.CONFLICT);
      expect(problem.code).toBe('INSUFFICIENT_TOKENS');
    }
  });

  it('lists transactions newest first with limit applied (US-05 / T-29)', () => {
    service.grantWelcomeBalance('usr-1', 30);
    service.holdEscrow('usr-1', 'bkg-1', 10);
    service.holdEscrow('usr-1', 'bkg-2', 5);

    const all = service.listTransactions('usr-1', 20);
    expect(all).toHaveLength(3);
    expect(all[0]).toMatchObject({
      type: 'ESCROW_HOLD',
      amount: -5,
      bookingId: 'bkg-2',
    });
    expect(all[1]).toMatchObject({
      type: 'ESCROW_HOLD',
      amount: -10,
      bookingId: 'bkg-1',
    });
    expect(all[2]).toMatchObject({
      type: 'WELCOME_GRANT',
      amount: 30,
      bookingId: null,
    });

    const limited = service.listTransactions('usr-1', 2);
    expect(limited).toHaveLength(2);
    expect(limited[0].bookingId).toBe('bkg-2');
    expect(limited[1].bookingId).toBe('bkg-1');
  });

  it.each([0, -1, 101, 1.5, Number.NaN])(
    'rejects transaction limit %p outside 1-100 with 400 (US-05 / T-30)',
    (badLimit) => {
      try {
        service.listTransactions('usr-1', badLimit);
        fail('Expected ProblemException');
      } catch (err) {
        expect(err).toBeInstanceOf(ProblemException);
        expect((err as ProblemException).problem.status).toBe(
          HttpStatus.BAD_REQUEST,
        );
        expect((err as ProblemException).problem.code).toBe('VALIDATION_ERROR');
      }
    },
  );

  it('rejects unbalanced ledger transactions (BR-04)', () => {
    const wallet = store.ensureUserWallet('usr-1');
    expect(() =>
      store.recordTransaction({
        type: 'ADMIN_CORRECTION',
        uniqueKey: 'bad-tx',
        createdBy: 'ADMIN',
        entries: [
          { walletId: PLATFORM_WALLET_ID, account: 'AVAILABLE', amount: -5 },
          { walletId: wallet.id, account: 'AVAILABLE', amount: 10 },
        ],
      }),
    ).toThrow(ProblemException);
  });
});
