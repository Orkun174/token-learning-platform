import {
  type AuthProvider,
  type ProviderIdentity,
  readProviderMode,
  stubSubject,
} from './provider-verifier';

export const ADMIN_IDENTITIES = Symbol('ADMIN_IDENTITIES');

/** The stub token that signs in as the demo administrator (local runs only). */
export const DEMO_ADMIN_TOKEN = 'demo-admin';

const PROVIDERS: readonly AuthProvider[] = ['google', 'github'];

function isProvider(value: string): value is AuthProvider {
  return (PROVIDERS as readonly string[]).includes(value);
}

/** The key of an account in the admin list: `provider:subject`. */
export function identityKey(identity: ProviderIdentity): string {
  return `${identity.provider}:${identity.subject}`;
}

/**
 * Reads `ADMIN_IDENTITIES`: a comma-separated list of `provider:subject`
 * entries, e.g. `github:12345,google:1098765432`. The subject is the stable
 * account id at the provider (the GitHub numeric user id, the Google `sub`).
 * An account in the list gets the ADMIN role when it signs in, so an
 * administrator exists again after the database is reset.
 *
 * With the stub verifier (never in production) the `demo-admin` token is
 * always an administrator, so local runs and the demo can resolve disputes.
 */
export function readAdminIdentities(
  env: NodeJS.ProcessEnv = process.env,
): ReadonlySet<string> {
  const identities = new Set<string>();
  for (const raw of (env.ADMIN_IDENTITIES ?? '').split(',')) {
    const entry = raw.trim();
    if (!entry) {
      continue;
    }
    const separator = entry.indexOf(':');
    const provider = entry.slice(0, separator).trim().toLowerCase();
    const subject = entry.slice(separator + 1).trim();
    if (separator < 0 || !isProvider(provider) || !subject) {
      throw new Error(
        `ADMIN_IDENTITIES entries must look like "github:12345" or "google:<sub>", got "${entry}"`,
      );
    }
    identities.add(identityKey({ provider, subject }));
  }

  if (readProviderMode(env) === 'stub') {
    for (const provider of PROVIDERS) {
      identities.add(
        identityKey({
          provider,
          subject: stubSubject(provider, DEMO_ADMIN_TOKEN),
        }),
      );
    }
  }
  return identities;
}
