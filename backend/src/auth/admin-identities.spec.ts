import { identityKey, readAdminIdentities } from './admin-identities';
import { stubSubject } from './provider-verifier';

describe('readAdminIdentities (ADMIN_IDENTITIES)', () => {
  const oauth = { AUTH_PROVIDER_MODE: 'oauth' };

  it('is empty when the variable is not set', () => {
    expect(readAdminIdentities(oauth).size).toBe(0);
    expect(
      readAdminIdentities({ ...oauth, ADMIN_IDENTITIES: ' , ' }).size,
    ).toBe(0);
  });

  it('reads comma-separated provider:subject entries and ignores spaces', () => {
    const admins = readAdminIdentities({
      ...oauth,
      ADMIN_IDENTITIES: ' github:12345 , GOOGLE:1098765432,',
    });

    expect([...admins].sort((a, b) => a.localeCompare(b))).toEqual([
      'github:12345',
      'google:1098765432',
    ]);
  });

  it('keeps a colon inside the subject', () => {
    const admins = readAdminIdentities({
      ...oauth,
      ADMIN_IDENTITIES: 'google:a:b',
    });
    expect(admins.has('google:a:b')).toBe(true);
  });

  it.each(['12345', 'gitlab:12345', 'github:', ':12345'])(
    'refuses to start with the invalid entry "%s"',
    (entry) => {
      expect(() =>
        readAdminIdentities({ ...oauth, ADMIN_IDENTITIES: entry }),
      ).toThrow('ADMIN_IDENTITIES entries must look like');
    },
  );

  it('adds the demo-admin stub account only in stub mode', () => {
    const demoAdmin = identityKey({
      provider: 'github',
      subject: stubSubject('github', 'demo-admin'),
    });

    expect(
      readAdminIdentities({ AUTH_PROVIDER_MODE: 'stub' }).has(demoAdmin),
    ).toBe(true);
    expect(readAdminIdentities({}).has(demoAdmin)).toBe(true);
    expect(readAdminIdentities(oauth).has(demoAdmin)).toBe(false);
    expect(readAdminIdentities({ NODE_ENV: 'production' }).has(demoAdmin)).toBe(
      false,
    );
  });
});
