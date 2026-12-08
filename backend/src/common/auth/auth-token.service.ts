import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

export type UserRole = 'USER' | 'ADMIN';

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
}

interface JwtPayload {
  sub: string;
  role: UserRole;
  iat: number;
  exp: number;
}

const DEFAULT_SECRET = 'dev-token-learning-secret';
const DEFAULT_TTL_SECONDS = 3600;

@Injectable()
export class AuthTokenService {
  private readonly secret: string;

  constructor() {
    this.secret = process.env.JWT_SECRET ?? DEFAULT_SECRET;
  }

  sign(user: AuthenticatedUser, ttlSeconds = DEFAULT_TTL_SECONDS): string {
    const now = Math.floor(Date.now() / 1000);
    const header = this.base64UrlEncode(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    );
    const payload = this.base64UrlEncode(
      JSON.stringify({
        sub: user.userId,
        role: user.role,
        iat: now,
        exp: now + ttlSeconds,
      } satisfies JwtPayload),
    );
    const signature = this.signData(`${header}.${payload}`);
    return `${header}.${payload}.${signature}`;
  }

  verify(token: string): AuthenticatedUser | null {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const [header, payload, signature] = parts;
    const expected = this.signData(`${header}.${payload}`);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const decoded = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      ) as Partial<JwtPayload>;

      if (
        typeof decoded.sub !== 'string' ||
        decoded.sub.length === 0 ||
        (decoded.role !== 'USER' && decoded.role !== 'ADMIN') ||
        typeof decoded.exp !== 'number'
      ) {
        return null;
      }

      const now = Math.floor(Date.now() / 1000);
      if (decoded.exp <= now) {
        return null;
      }

      return { userId: decoded.sub, role: decoded.role };
    } catch {
      return null;
    }
  }

  private signData(data: string): string {
    return createHmac('sha256', this.secret).update(data).digest('base64url');
  }

  private base64UrlEncode(input: string): string {
    return Buffer.from(input, 'utf8').toString('base64url');
  }
}
