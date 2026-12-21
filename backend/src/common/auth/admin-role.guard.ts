import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ProblemException } from '../problem.exception';
import type { AuthenticatedRequest } from './bearer-auth.guard';

/**
 * Enforces the ADMIN role on `/admin/*` endpoints (NFR-05, openapi.yaml AdminOnly).
 * Must run after `BearerAuthGuard`.
 */
@Injectable()
export class AdminRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || request.user.role !== 'ADMIN') {
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        'Forbidden',
        'ADMIN_ROLE_REQUIRED',
        'Administrator role is required',
      );
    }
    return true;
  }
}
