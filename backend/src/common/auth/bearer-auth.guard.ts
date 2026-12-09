import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { ProblemException } from '../problem.exception';
import { AuthenticatedUser, AuthTokenService } from './auth-token.service';

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class BearerAuthGuard implements CanActivate {
  constructor(private readonly authTokenService: AuthTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ProblemException(
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
        'UNAUTHORIZED',
        'Missing or malformed bearer access token',
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const user = this.authTokenService.verify(token);
    if (!user) {
      throw new ProblemException(
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
        'UNAUTHORIZED',
        'Invalid or expired access token',
      );
    }

    request.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new ProblemException(
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
        'UNAUTHORIZED',
      );
    }
    return request.user;
  },
);
