import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { ProblemException } from '../problem.exception';
import { AuthTokenService } from './auth-token.service';
import { AuthenticatedRequest, BearerAuthGuard } from './bearer-auth.guard';

function contextFor(request: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('BearerAuthGuard (US-04 / T-05)', () => {
  const tokens = new AuthTokenService();
  const guard = new BearerAuthGuard(tokens);

  it.each([
    ['no Authorization header', {}],
    ['a non-bearer scheme', { authorization: 'Basic dXNlcjpwYXNz' }],
    ['an invalid token', { authorization: 'Bearer not.a.jwt' }],
    ['an expired token', null],
  ])('throws 401 UNAUTHORIZED for %s', (_label, headers) => {
    const request = {
      headers:
        headers ??
        ({
          authorization: `Bearer ${tokens.sign({ userId: 'usr-1', role: 'USER' }, -1)}`,
        } as Record<string, string>),
    } as Partial<AuthenticatedRequest>;

    let thrown: unknown;
    try {
      guard.canActivate(contextFor(request));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ProblemException);
    expect((thrown as ProblemException).problem).toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
      code: 'UNAUTHORIZED',
    });
    expect(request.user).toBeUndefined();
  });

  it('attaches the authenticated user for a valid bearer token', () => {
    const request = {
      headers: {
        authorization: `Bearer ${tokens.sign({ userId: 'usr-7', role: 'USER' })}`,
      },
    } as Partial<AuthenticatedRequest>;

    expect(guard.canActivate(contextFor(request))).toBe(true);
    expect(request.user).toEqual({ userId: 'usr-7', role: 'USER' });
  });
});
