import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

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

/** Default of `JWT_TTL_MINUTES`, see docs/architecture/deployment.md. */
export const DEFAULT_TTL_MINUTES = 60;

function readSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set when NODE_ENV is production');
  }
  // Outside production a random per-process secret lets local runs and tests
  // start without setup; tokens then stop working when the process restarts.
  return randomBytes(32).toString('base64url');
}

function readTtlSeconds(): number {
  const raw = process.env.JWT_TTL_MINUTES?.trim();
  if (!raw) {
    return DEFAULT_TTL_MINUTES * 60;
  }
  const minutes = Number(raw);
  if (!Number.isInteger(minutes) || minutes < 1) {
    throw new Error(`JWT_TTL_MINUTES must be a positive integer, got "${raw}"`);
  }
  return minutes * 60;
}

@Injectable()
export class AuthTokenService {
  private readonly secret: string;
  private readonly ttlSeconds: number;

  constructor() {
    this.secret = readSecret();
    this.ttlSeconds = readTtlSeconds();
  }

  sign(user: AuthenticatedUser, ttlSeconds = this.ttlSeconds): string {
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
      const decodedHeader = JSON.parse(
        Buffer.from(header, 'base64url').toString('utf8'),
      ) as { alg?: unknown };
      if (decodedHeader.alg !== 'HS256') {
        return null;
      }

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
