import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

/**
 * Applies every migration in prisma/migrations to an empty PostgreSQL database
 * (PGlite, PostgreSQL compiled to WebAssembly) and checks that the database
 * itself enforces the business rules of data-model.md §2.1.
 */
const MIGRATIONS_DIR = join(__dirname, '..', '..', 'prisma', 'migrations');

function migrationScripts(): string[] {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) =>
      readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8'),
    );
}

describe('database migrations', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await PGlite.create();
    for (const script of migrationScripts()) {
      await db.exec(script);
    }
  }, 60_000);

  afterAll(async () => {
    await db.close();
  });

  // Each test runs in a transaction that is rolled back, so tests do not see each other's rows.
  beforeEach(async () => {
    await db.exec('BEGIN');
    await seed();
  });

  afterEach(async () => {
    await db.exec('ROLLBACK');
  });

  async function seed(): Promise<void> {
    await db.exec(`
      INSERT INTO users (id, provider, provider_subject) VALUES
        ('usr-pupil', 'google', 'g-1'),
        ('usr-educator', 'github', 'gh-1');
      INSERT INTO wallets (id, user_id, kind) VALUES
        ('wal-platform', NULL, 'PLATFORM'),
        ('wal-pupil', 'usr-pupil', 'USER'),
        ('wal-educator', 'usr-educator', 'USER');
      INSERT INTO lessons (id, educator_id, subject, level, duration_minutes, price) VALUES
        ('les-1', 'usr-educator', 'Python', 'BEGINNER', 60, 10);
    `);
  }

  /** Runs SQL inside a savepoint, checks constraints, and returns the error message if it fails. */
  async function attempt(sql: string): Promise<string | null> {
    await db.exec('SAVEPOINT attempt');
    try {
      await db.exec(sql);
      await db.exec('SET CONSTRAINTS ALL IMMEDIATE');
      await db.exec('RELEASE SAVEPOINT attempt');
      return null;
    } catch (error) {
      await db.exec('ROLLBACK TO SAVEPOINT attempt');
      return (error as Error).message;
    }
  }

  function transaction(
    id: string,
    type: string,
    key: string,
    entries: string,
  ): string {
    return `
      INSERT INTO ledger_transactions (id, type, unique_key, created_by)
        VALUES ('${id}', '${type}', '${key}', 'SYSTEM');
      INSERT INTO ledger_entries (id, transaction_id, wallet_id, account, amount) VALUES ${entries};
    `;
  }

  function welcomeGrant(id: string, wallet: string, amount: number): string {
    return transaction(
      id,
      'WELCOME_GRANT',
      `welcome:${wallet}`,
      `('${id}-1', '${id}', 'wal-platform', 'AVAILABLE', -${amount}),
       ('${id}-2', '${id}', '${wallet}', 'AVAILABLE', ${amount})`,
    );
  }

  function booking(
    id: string,
    status: string,
    startsAt = '2026-12-20T10:00:00Z',
  ): string {
    return `
      INSERT INTO bookings (id, lesson_id, pupil_id, educator_id, starts_at, ends_at, token_cost, status)
        VALUES ('${id}', 'les-1', 'usr-pupil', 'usr-educator', '${startsAt}',
                timestamptz '${startsAt}' + interval '60 minutes', 10, '${status}');
    `;
  }

  async function balance(wallet: string, account: string): Promise<number> {
    const result = await db.query<{ total: number }>(
      `SELECT coalesce(sum(amount), 0)::int AS total FROM ledger_entries
         WHERE wallet_id = $1 AND account = $2`,
      [wallet, account],
    );
    return result.rows[0].total;
  }

  it('creates every table of the data model on an empty database', async () => {
    const result = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const tables = result.rows.map((row) => row.table_name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'users',
        'availability_slots',
        'wallets',
        'ledger_transactions',
        'ledger_entries',
        'lessons',
        'bookings',
        'disputes',
        'ratings',
        'messages',
        'audit_logs',
      ]),
    );
  });

  it('stores the profile fields and the weekly availability of a user', async () => {
    expect(
      await attempt(`
        UPDATE users SET display_name = 'Ayşe K.', bio = 'Python tutor',
          skills = ARRAY['python', 'sql'], interests = ARRAY['music']
          WHERE id = 'usr-educator';
        INSERT INTO availability_slots (id, user_id, day_of_week, start_time, end_time)
          VALUES ('av-1', 'usr-educator', 'MON', '18:00', '20:00');
      `),
    ).toBeNull();
    const result = await db.query<{ skills: string[] }>(
      `SELECT skills FROM users WHERE id = 'usr-educator'`,
    );
    expect(result.rows[0].skills).toEqual(['python', 'sql']);
  });

  it('rejects an availability slot that ends before it starts', async () => {
    expect(
      await attempt(`
        INSERT INTO availability_slots (id, user_id, day_of_week, start_time, end_time)
          VALUES ('av-2', 'usr-educator', 'MON', '20:00', '18:00');
      `),
    ).toMatch(/availability_slots_range_check/);
  });

  it('rejects a second account for the same OAuth identity', async () => {
    expect(
      await attempt(
        `INSERT INTO users (id, provider, provider_subject) VALUES ('usr-x', 'google', 'g-1')`,
      ),
    ).toMatch(/users_provider_provider_subject_key/);
  });

  it('accepts a balanced transaction and computes balances from the entries', async () => {
    expect(await attempt(welcomeGrant('txn-1', 'wal-pupil', 50))).toBeNull();
    expect(
      await attempt(
        transaction(
          'txn-2',
          'ESCROW_HOLD',
          'hold:bkg-1',
          `('txn-2-1', 'txn-2', 'wal-pupil', 'AVAILABLE', -10),
           ('txn-2-2', 'txn-2', 'wal-pupil', 'HELD', 10)`,
        ),
      ),
    ).toBeNull();
    expect(await balance('wal-pupil', 'AVAILABLE')).toBe(40);
    expect(await balance('wal-pupil', 'HELD')).toBe(10);
    expect(await balance('wal-platform', 'AVAILABLE')).toBe(-50);
  });

  it('rejects a transaction whose entries do not add up to zero', async () => {
    expect(
      await attempt(
        transaction(
          'txn-3',
          'WELCOME_GRANT',
          'welcome:wal-pupil',
          `('txn-3-1', 'txn-3', 'wal-platform', 'AVAILABLE', -10),
           ('txn-3-2', 'txn-3', 'wal-pupil', 'AVAILABLE', 20)`,
        ),
      ),
    ).toMatch(/not balanced/);
  });

  it('rejects a transaction with a single entry', async () => {
    expect(
      await attempt(
        transaction(
          'txn-4',
          'ADMIN_CORRECTION',
          'correction:1',
          `('txn-4-1', 'txn-4', 'wal-pupil', 'AVAILABLE', 5)`,
        ),
      ),
    ).toMatch(/not balanced/);
  });

  it('rejects an entry with amount zero', async () => {
    expect(
      await attempt(
        transaction(
          'txn-5',
          'ADMIN_CORRECTION',
          'correction:2',
          `('txn-5-1', 'txn-5', 'wal-pupil', 'AVAILABLE', 0),
           ('txn-5-2', 'txn-5', 'wal-platform', 'AVAILABLE', 0)`,
        ),
      ),
    ).toMatch(/ledger_entries_amount_check/);
  });

  it('rejects a movement that makes a user balance negative', async () => {
    expect(await attempt(welcomeGrant('txn-6', 'wal-pupil', 5))).toBeNull();
    expect(
      await attempt(
        transaction(
          'txn-7',
          'ESCROW_HOLD',
          'hold:bkg-2',
          `('txn-7-1', 'txn-7', 'wal-pupil', 'AVAILABLE', -10),
           ('txn-7-2', 'txn-7', 'wal-pupil', 'HELD', 10)`,
        ),
      ),
    ).toMatch(/negative AVAILABLE balance/);
    expect(await balance('wal-pupil', 'AVAILABLE')).toBe(5);
  });

  it('runs a ledger movement at most once per unique key', async () => {
    expect(await attempt(welcomeGrant('txn-8', 'wal-pupil', 50))).toBeNull();
    expect(await attempt(welcomeGrant('txn-9', 'wal-pupil', 50))).toMatch(
      /ledger_transactions_unique_key_key/,
    );
    expect(await balance('wal-pupil', 'AVAILABLE')).toBe(50);
  });

  it.each([
    ['UPDATE ledger_entries SET amount = 99', 'ledger_entries'],
    ['DELETE FROM ledger_entries', 'ledger_entries'],
    [
      `UPDATE ledger_transactions SET unique_key = 'other'`,
      'ledger_transactions',
    ],
    ['DELETE FROM ledger_transactions', 'ledger_transactions'],
  ])('keeps the ledger append-only: %s is rejected', async (sql, table) => {
    expect(await attempt(welcomeGrant('txn-10', 'wal-pupil', 50))).toBeNull();
    expect(await attempt(sql)).toMatch(new RegExp(`${table} is append-only`));
  });

  it('keeps the audit log append-only', async () => {
    expect(
      await attempt(`
        INSERT INTO audit_logs (id, action, actor_type, target_type, target_id)
          VALUES ('aud-1', 'DISPUTE_RESOLVED', 'SYSTEM', 'DISPUTE', 'dsp-1');
      `),
    ).toBeNull();
    expect(await attempt(`UPDATE audit_logs SET action = 'X'`)).toMatch(
      /append-only/,
    );
    expect(await attempt('DELETE FROM audit_logs')).toMatch(/append-only/);
  });

  it('allows only one platform wallet and no user wallet without a user', async () => {
    expect(
      await attempt(
        `INSERT INTO wallets (id, user_id, kind) VALUES ('wal-p2', NULL, 'PLATFORM')`,
      ),
    ).toMatch(/wallets_single_platform_key/);
    expect(
      await attempt(
        `INSERT INTO wallets (id, user_id, kind) VALUES ('wal-u2', NULL, 'USER')`,
      ),
    ).toMatch(/wallets_kind_owner_check/);
  });

  it('rejects lessons outside the price and duration limits', async () => {
    const lesson = (id: string, minutes: number, price: number) => `
      INSERT INTO lessons (id, educator_id, subject, level, duration_minutes, price)
        VALUES ('${id}', 'usr-educator', 'SQL', 'ADVANCED', ${minutes}, ${price});
    `;
    expect(await attempt(lesson('les-a', 10, 10))).toMatch(
      /lessons_duration_check/,
    );
    expect(await attempt(lesson('les-b', 200, 10))).toMatch(
      /lessons_duration_check/,
    );
    expect(await attempt(lesson('les-c', 60, 0))).toMatch(
      /lessons_price_check/,
    );
  });

  it('lets only one active booking take an educator slot', async () => {
    expect(await attempt(booking('bkg-1', 'CONFIRMED'))).toBeNull();
    expect(await attempt(booking('bkg-2', 'PENDING'))).toMatch(
      /bookings_active_slot_key/,
    );
    expect(
      await attempt(
        `UPDATE bookings SET status = 'CANCELLED' WHERE id = 'bkg-1'`,
      ),
    ).toBeNull();
    expect(await attempt(booking('bkg-3', 'PENDING'))).toBeNull();
  });

  it('rejects a booking that ends before it starts', async () => {
    expect(
      await attempt(`
        INSERT INTO bookings (id, lesson_id, pupil_id, educator_id, starts_at, ends_at, token_cost)
          VALUES ('bkg-9', 'les-1', 'usr-pupil', 'usr-educator',
                  '2026-12-20T10:00:00Z', '2026-12-20T09:00:00Z', 10);
      `),
    ).toMatch(/bookings_time_range_check/);
  });

  it('allows one dispute per booking and needs a decision once it is resolved', async () => {
    expect(await attempt(booking('bkg-4', 'DISPUTED'))).toBeNull();
    const dispute = (id: string) => `
      INSERT INTO disputes (id, booking_id, reason) VALUES ('${id}', 'bkg-4', 'EDUCATOR_ABSENT');
    `;
    expect(await attempt(dispute('dsp-1'))).toBeNull();
    expect(await attempt(dispute('dsp-2'))).toMatch(/disputes_booking_id_key/);
    expect(
      await attempt(
        `UPDATE disputes SET status = 'RESOLVED_REFUND' WHERE id = 'dsp-1'`,
      ),
    ).toMatch(/disputes_decision_check/);
    expect(
      await attempt(
        `UPDATE disputes SET status = 'RESOLVED_REFUND', decision = 'NO_SHOW' WHERE id = 'dsp-1'`,
      ),
    ).toBeNull();
  });

  it('allows one rating from 1 to 5 per participant per booking', async () => {
    expect(await attempt(booking('bkg-5', 'COMPLETED'))).toBeNull();
    const rating = (id: string, score: number) => `
      INSERT INTO ratings (id, booking_id, rater_id, ratee_id, score)
        VALUES ('${id}', 'bkg-5', 'usr-pupil', 'usr-educator', ${score});
    `;
    expect(await attempt(rating('rat-0', 6))).toMatch(/ratings_score_check/);
    expect(await attempt(rating('rat-1', 5))).toBeNull();
    expect(await attempt(rating('rat-2', 4))).toMatch(
      /ratings_booking_id_rater_id_key/,
    );
  });
});
