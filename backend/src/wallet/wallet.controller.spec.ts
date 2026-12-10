import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LedgerStore } from './ledger.store';
import { WalletController } from './wallet.controller';
import { DEFAULT_TRANSACTIONS_LIMIT, WalletService } from './wallet.service';

describe('WalletController (US-04, US-05)', () => {
  const user = { userId: 'usr-1', role: 'USER' as const };
  let walletService: WalletService;
  let controller: WalletController;

  beforeEach(() => {
    walletService = new WalletService(new LedgerStore());
    controller = new WalletController(walletService);
    walletService.grantWelcomeBalance(user.userId, 10);
  });

  it('returns the balance of the signed-in user', () => {
    expect(controller.getBalance(user)).toEqual({
      userId: 'usr-1',
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('uses the default limit when none is given and parses a valid one', () => {
    const spy = jest.spyOn(walletService, 'listTransactions');

    expect(controller.listTransactions(user)).toHaveLength(1);
    expect(spy).toHaveBeenLastCalledWith('usr-1', DEFAULT_TRANSACTIONS_LIMIT);

    controller.listTransactions(user, ' 7 ');
    expect(spy).toHaveBeenLastCalledWith('usr-1', 7);
  });

  it.each(['abc', '1.5', '', '10tokens', '0', '101', '-1'])(
    'rejects limit=%p with 400 VALIDATION_ERROR',
    (limit) => {
      let thrown: unknown;
      try {
        controller.listTransactions(user, limit);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(ProblemException);
      expect((thrown as ProblemException).problem).toMatchObject({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
      });
    },
  );
});
