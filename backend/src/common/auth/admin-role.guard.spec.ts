import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { ProblemException } from '../problem.exception';
import { AdminRoleGuard } from './admin-role.guard';
import type { AuthenticatedRequest } from './bearer-auth.guard';

function makeContext(user?: {
  userId: string;
  role: 'USER' | 'ADMIN';
}): ExecutionContext {
  const request: Partial<AuthenticatedRequest> = { user };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('AdminRoleGuard', () => {
  const guard = new AdminRoleGuard();

  it('allows ADMIN users', () => {
    expect(
      guard.canActivate(makeContext({ userId: 'adm-1', role: 'ADMIN' })),
    ).toBe(true);
  });

  it('rejects non-admin or missing users with 403 ADMIN_ROLE_REQUIRED', () => {
    for (const user of [
      undefined,
      { userId: 'usr-1', role: 'USER' as const },
    ]) {
      try {
        guard.canActivate(makeContext(user));
        fail('Expected ProblemException');
      } catch (err) {
        expect(err).toBeInstanceOf(ProblemException);
        expect((err as ProblemException).problem).toMatchObject({
          status: HttpStatus.FORBIDDEN,
          code: 'ADMIN_ROLE_REQUIRED',
        });
      }
    }
  });
});
