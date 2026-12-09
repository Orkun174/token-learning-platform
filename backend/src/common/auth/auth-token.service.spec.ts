import { createHmac } from 'node:crypto';
import { AuthTokenService } from './auth-token.service';

const TEST_SECRET = 'unit-test-secret';

const ENV_KEYS = ['JWT_SECRET', 'JWT_TTL_MINUTES', 'NODE_ENV'] as const;

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function forge(header: object, payload: object, secret: string): string {
  const data = `${encode(header)}.${encode(payload)}`;
  const signature = createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  return `${data}.${signature}`;
}

describe('AuthTokenService (ADR-07)', () => {
  const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    jest.useRealTimers();
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  });

  it('signs a token that it verifies back to the same user', () => {
    const service = new AuthTokenService();
    const token = service.sign({ userId: 'usr-1', role: 'ADMIN' });

    expect(service.verify(token)).toEqual({ userId: 'usr-1', role: 'ADMIN' });
  });

  it('generates a random secret per instance outside production', () => {
    const token = new AuthTokenService().sign({
      userId: 'usr-1',
      role: 'USER',
    });
    expect(new AuthTokenService().verify(token)).toBeNull();
  });

  it('accepts a token forged with JWT_SECRET only when the secrets match', () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const token = forge(
      { alg: 'HS256', typ: 'JWT' },
      { sub: 'usr-9', role: 'USER', iat: 0, exp: 9_999_999_999 },
      TEST_SECRET,
    );
    expect(new AuthTokenService().verify(token)).toEqual({
      userId: 'usr-9',
      role: 'USER',
    });
  });

  it('rejects tokens signed with another secret', () => {
    process.env.JWT_SECRET = 'secret-a';
    const token = new AuthTokenService().sign({
      userId: 'usr-1',
      role: 'USER',
    });
    process.env.JWT_SECRET = 'secret-b';

    expect(new AuthTokenService().verify(token)).toBeNull();
  });

  it('refuses to start in production without JWT_SECRET', () => {
    process.env.NODE_ENV = 'production';
    expect(() => new AuthTokenService()).toThrow(
      'JWT_SECRET must be set when NODE_ENV is production',
    );

    process.env.JWT_SECRET = '   ';
    expect(() => new AuthTokenService()).toThrow('JWT_SECRET must be set');

    process.env.JWT_SECRET = 'a-real-secret';
    expect(() => new AuthTokenService()).not.toThrow();
  });

  it('uses JWT_TTL_MINUTES for the token lifetime', () => {
    jest.useFakeTimers({ now: new Date('2099-01-01T00:00:00Z') });
    process.env.JWT_TTL_MINUTES = '5';
    const service = new AuthTokenService();
    const token = service.sign({ userId: 'usr-1', role: 'USER' });

    jest.setSystemTime(new Date('2099-01-01T00:04:59Z'));
    expect(service.verify(token)).not.toBeNull();

    jest.setSystemTime(new Date('2099-01-01T00:05:00Z'));
    expect(service.verify(token)).toBeNull();
  });

  it.each(['0', '-3', '1.5', 'ten'])('rejects JWT_TTL_MINUTES=%s', (value) => {
    process.env.JWT_TTL_MINUTES = value;
    expect(() => new AuthTokenService()).toThrow(
      'JWT_TTL_MINUTES must be a positive integer',
    );
  });

  it.each([
    ['a token without three parts', 'abc.def'],
    ['a tampered payload', 'TAMPER'],
    [
      'a token whose alg is not HS256',
      forge(
        { alg: 'none', typ: 'JWT' },
        { sub: 'usr-1', role: 'USER', iat: 0, exp: 9_999_999_999 },
        TEST_SECRET,
      ),
    ],
    [
      'a token with an unknown role',
      forge(
        { alg: 'HS256', typ: 'JWT' },
        { sub: 'usr-1', role: 'ROOT', iat: 0, exp: 9_999_999_999 },
        TEST_SECRET,
      ),
    ],
    [
      'a token without a subject',
      forge(
        { alg: 'HS256', typ: 'JWT' },
        { role: 'USER', iat: 0, exp: 9_999_999_999 },
        TEST_SECRET,
      ),
    ],
    [
      'a token whose payload is not JSON',
      (() => {
        const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${Buffer.from('not-json').toString('base64url')}`;
        const sig = createHmac('sha256', TEST_SECRET)
          .update(data)
          .digest('base64url');
        return `${data}.${sig}`;
      })(),
    ],
  ])('returns null for %s', (_label, token) => {
    process.env.JWT_SECRET = TEST_SECRET;
    const service = new AuthTokenService();
    if (token === 'TAMPER') {
      const [header, , signature] = service
        .sign({ userId: 'usr-1', role: 'USER' })
        .split('.');
      const payload = encode({
        sub: 'usr-1',
        role: 'ADMIN',
        iat: 0,
        exp: 9_999_999_999,
      });
      expect(service.verify(`${header}.${payload}.${signature}`)).toBeNull();
      return;
    }
    expect(service.verify(token)).toBeNull();
  });
});
