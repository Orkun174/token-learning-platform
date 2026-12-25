import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseUrl = 'http://127.0.0.1:8300/api';
const project = 'tlp-db-integration';
const composeArgs = ['compose', '-p', project, '--env-file', '.env.example',
  '-f', 'docker-compose.yml', '-f', 'integration/compose.test.yml'];

function compose(args, input) {
  return execFileSync('docker', [...composeArgs, ...args], {
    cwd: root, encoding: 'utf8', input, timeout: 180_000,
  }).trim();
}

// Queries target the isolated QA database only. Values are escaped as SQL literals.
const lit = (value) => "'" + String(value).replaceAll("'", "''") + "'";
function sql(query) {
  return compose(['exec', '-T', 'db', 'psql', '-X', '-qAt', '-v',
    'ON_ERROR_STOP=1', '-U', 'qa', '-d', 'tlp_qa'], query);
}
function rows(query) {
  return JSON.parse(sql(`SELECT COALESCE(json_agg(row_data), '[]'::json) FROM (${query}) row_data;`));
}

async function request(path, { session, method = 'GET', body, status = 200 } = {}) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      // Do not reuse a connection to the API process after a container restart.
      Connection: 'close',
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json();
  if (status === 'failure') {
    assert.ok(response.status >= 400 && response.status < 600, `${method} ${path}: expected an error`);
  } else {
    assert.equal(response.status, status, `${method} ${path}: ${data.code ?? response.status}`);
  }
  return data;
}

async function waitForApi() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/health`, {
        headers: { Connection: 'close' },
        signal: AbortSignal.timeout(2_000),
      });
      const health = await response.json();
      if (response.ok && health.status === 'ok') return;
    } catch {
      // The published Docker port may briefly be unavailable after a restart.
    }
    await delay(500);
  }
  assert.fail('API did not become reachable from the host after restart');
}

const login = (token) => request('/auth/login', { method: 'POST', body: { provider: 'google', token } });
const getBooking = (session, id) => request(`/bookings/${id}`, { session });
const action = (session, id, name, status = 200) => request(`/bookings/${id}/${name}`, {
  session, method: 'POST', status,
});

async function fixture() {
  const runId = randomUUID();
  const pupilToken = `qa-pupil-${runId}`;
  const pupil = await login(pupilToken);
  const educator = await login(`qa-educator-${runId}`);
  assert.equal(pupil.isNewUser, true);
  assert.equal(educator.isNewUser, true);
  const subject = `QA ${runId}`;
  const lesson = await request('/lessons', {
    session: educator, method: 'POST', status: 201,
    body: { subject, level: 'BEGINNER', durationMinutes: 60, price: 5, description: 'Database integration test' },
  });
  const listings = await request(`/lessons?subject=${encodeURIComponent(subject)}`, { session: pupil });
  assert.ok(listings.some((item) => item.id === lesson.id), 'Published lesson is searchable');
  const booking = await request('/bookings', {
    session: pupil, method: 'POST', status: 201,
    body: { lessonId: lesson.id, startsAt: new Date(Date.now() + 48 * 3600_000).toISOString() },
  });
  assert.equal(booking.status, 'PENDING');
  return { pupil, educator, pupilToken, lesson, subject, booking };
}

function dbBooking(id) {
  const found = rows(`SELECT id, lesson_id, pupil_id, educator_id, token_cost, status, meeting_link, dispute_deadline
    FROM bookings WHERE id = ${lit(id)}`);
  assert.equal(found.length, 1, 'Booking must exist in PostgreSQL');
  return found[0];
}

function dbBalance(userId) {
  const found = rows(`SELECT w.id,
    COALESCE(sum(e.amount) FILTER (WHERE e.account = 'AVAILABLE'), 0) AS available,
    COALESCE(sum(e.amount) FILTER (WHERE e.account = 'HELD'), 0) AS held
    FROM wallets w LEFT JOIN ledger_entries e ON e.wallet_id = w.id
    WHERE w.user_id = ${lit(userId)} GROUP BY w.id`);
  assert.equal(found.length, 1, 'User must have exactly one PostgreSQL wallet');
  return { available: found[0].available, held: found[0].held };
}

async function checkBalance(session, available, held) {
  const balance = await request('/wallet/balance', { session });
  assert.equal(balance.tokenBalance, available);
  assert.equal(balance.heldTokens, held);
  assert.deepEqual(dbBalance(session.userId), { available, held });
}

function bookingLedger(id) {
  return rows(`SELECT t.id, t.type, t.unique_key, t.sequence, w.user_id, e.account, e.amount
    FROM ledger_transactions t LEFT JOIN ledger_entries e ON e.transaction_id = t.id
    LEFT JOIN wallets w ON w.id = e.wallet_id
    WHERE t.booking_id = ${lit(id)} ORDER BY t.sequence, e.id`);
}

function checkEntries(entries, expected) {
  assert.equal(new Set(entries.map((entry) => entry.id)).size, 1, 'Exactly one transaction');
  assert.deepEqual(entries.map(({ user_id, account, amount }) => [user_id, account, amount]).sort(), expected.sort());
  assert.equal(entries.reduce((sum, entry) => sum + entry.amount, 0), 0, 'Ledger must balance');
}

function checkLedger({ pupil, educator, booking }, finalType = null) {
  const ledger = bookingLedger(booking.id);
  const types = new Set(ledger.map((entry) => entry.type));
  assert.deepEqual([...types], finalType ? ['ESCROW_HOLD', finalType] : ['ESCROW_HOLD']);
  checkEntries(ledger.filter((entry) => entry.type === 'ESCROW_HOLD'), [
    [pupil.userId, 'AVAILABLE', -5], [pupil.userId, 'HELD', 5],
  ]);
  if (finalType) {
    checkEntries(ledger.filter((entry) => entry.type === finalType), [
      [pupil.userId, 'HELD', -5],
      [finalType === 'ESCROW_REFUND' ? pupil.userId : educator.userId, 'AVAILABLE', 5],
    ]);
  }
}

async function confirm(f) {
  const result = await action(f.educator, f.booking.id, 'confirm');
  assert.equal(result.status, 'CONFIRMED');
  assert.equal(dbBooking(f.booking.id).status, 'CONFIRMED');
  await checkBalance(f.pupil, 5, 5);
  await checkBalance(f.educator, 10, 0);
  checkLedger(f);
}

before(() => {
  const config = JSON.parse(compose(['config', '--format', 'json']));
  assert.equal(config.name, project);
  assert.equal(config.services.db.environment.POSTGRES_DB, 'tlp_qa');
  assert.equal(config.services.api.environment.DATABASE_URL, 'postgresql://qa:qa-only@db:5432/tlp_qa');
  assert.equal(config.services.api.environment.NODE_ENV, 'test');
  assert.equal(config.services.api.environment.AUTH_PROVIDER_MODE, 'stub');
  assert.equal(config.volumes.pgdata.name, `${project}_pgdata`);
  assert.ok(config.services.api.ports.some((port) => port.host_ip === '127.0.0.1' && String(port.published) === '8300' && port.target === 3000));
  assert.equal(sql("SELECT current_database() || ':' || current_user;"), 'tlp_qa:qa');
});

test('DB-01: sign-in grants tokens once; publishing and booking are persisted', async () => {
  const f = await fixture();
  const again = await login(f.pupilToken);
  assert.equal(again.userId, f.pupil.userId);
  assert.equal(again.isNewUser, false);
  assert.equal(rows(`SELECT id FROM users WHERE id = ${lit(f.pupil.userId)}`).length, 1);
  await checkBalance(again, 10, 0);
  await checkBalance(f.educator, 10, 0);
  const grant = rows(`SELECT t.id, w.user_id, e.account, e.amount
    FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id
    JOIN wallets w ON w.id = e.wallet_id WHERE t.type = 'WELCOME_GRANT'
    AND t.id IN (SELECT e2.transaction_id FROM ledger_entries e2 JOIN wallets w2 ON w2.id = e2.wallet_id
    WHERE w2.user_id = ${lit(f.pupil.userId)})`);
  checkEntries(grant, [[null, 'AVAILABLE', -10], [f.pupil.userId, 'AVAILABLE', 10]]);
  assert.deepEqual(rows(`SELECT educator_id, subject, price FROM lessons WHERE id = ${lit(f.lesson.id)}`), [
    { educator_id: f.educator.userId, subject: f.subject, price: 5 },
  ]);
  const db = dbBooking(f.booking.id);
  assert.equal(db.lesson_id, f.lesson.id);
  assert.equal(db.pupil_id, f.pupil.userId);
  assert.equal(db.educator_id, f.educator.userId);
  assert.equal(db.token_cost, 5);
  assert.equal(db.status, 'PENDING');
  assert.deepEqual(bookingLedger(f.booking.id), []);
});

test('DB-02: confirmation holds tokens once and cancellation refunds once', async () => {
  const f = await fixture();
  await confirm(f);
  const duplicateConfirmation = await action(f.educator, f.booking.id, 'confirm', 409);
  assert.equal(duplicateConfirmation.code, 'INVALID_STATUS_TRANSITION');
  checkLedger(f);
  const cancelled = await action(f.pupil, f.booking.id, 'cancel');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(dbBooking(f.booking.id).status, 'CANCELLED');
  const duplicateCancellation = await action(f.pupil, f.booking.id, 'cancel', 409);
  assert.equal(duplicateCancellation.code, 'INVALID_STATUS_TRANSITION');
  await checkBalance(f.pupil, 10, 0);
  await checkBalance(f.educator, 10, 0);
  checkLedger(f, 'ESCROW_REFUND');
});

test('DB-03: cancelling a pending booking does not write escrow entries', async () => {
  const f = await fixture();
  assert.equal((await action(f.pupil, f.booking.id, 'cancel')).status, 'CANCELLED');
  assert.equal(dbBooking(f.booking.id).status, 'CANCELLED');
  await checkBalance(f.pupil, 10, 0);
  await checkBalance(f.educator, 10, 0);
  assert.deepEqual(bookingLedger(f.booking.id), []);
});

test('DB-04: the real scheduler completes a lesson and pays the educator once', async () => {
  const f = await fixture();
  await confirm(f);
  // Simulate the end of the dispute window without waiting a full day.
  // Only the test booking's timestamps are changed, not its status or ledger.
  sql(`UPDATE bookings SET starts_at = now() - interval '26 hours',
    ends_at = now() - interval '25 hours', dispute_deadline = now() - interval '1 hour'
    WHERE id = ${lit(f.booking.id)} AND status = 'CONFIRMED';`);
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && (await getBooking(f.pupil, f.booking.id)).status !== 'COMPLETED') {
    await delay(500);
  }
  assert.equal((await getBooking(f.pupil, f.booking.id)).status, 'COMPLETED');
  assert.equal(dbBooking(f.booking.id).status, 'COMPLETED');
  await checkBalance(f.pupil, 5, 0);
  await checkBalance(f.educator, 15, 0);
  checkLedger(f, 'ESCROW_RELEASE');
  await delay(2500); // At least two more scheduler ticks.
  checkLedger(f, 'ESCROW_RELEASE');
});

test('DB-05: accounts, lessons, bookings and wallet survive an API restart', async () => {
  const f = await fixture();
  await confirm(f);
  const beforeRestart = dbBooking(f.booking.id);
  compose(['restart', 'api']);
  compose(['up', '-d', '--no-build', '--wait', '--wait-timeout', '120', 'api']);
  await waitForApi();
  const again = await login(f.pupilToken);
  assert.equal(again.userId, f.pupil.userId);
  assert.equal(again.isNewUser, false);
  const listings = await request(`/lessons?subject=${encodeURIComponent(f.subject)}`, { session: again });
  assert.ok(listings.some((item) => item.id === f.lesson.id));
  assert.equal((await getBooking(again, f.booking.id)).status, 'CONFIRMED');
  assert.deepEqual(dbBooking(f.booking.id), beforeRestart);
  await checkBalance(again, 5, 5);
  checkLedger(f);
});

// TC-31: deferred triggers fail at COMMIT, proving that a real database write
// was attempted. A sequence records the attempt even when the transaction rolls back.
// Both write paths are tested separately to detect split transactions in either order.
for (const { name, table, event, condition } of [
  { name: 'ledger write', table: 'ledger_transactions', event: 'INSERT',
    condition: (id) => `NEW.booking_id = ${lit(id)} AND NEW.type = 'ESCROW_HOLD'` },
  { name: 'booking update', table: 'bookings', event: 'UPDATE',
    condition: (id) => `NEW.id = ${lit(id)} AND NEW.status = 'CONFIRMED'` },
]) {
  test(`TC-31: confirmation rolls back when ${name} fails`, async () => {
    const f = await fixture();
    const id = f.booking.id;
    const original = dbBooking(id);
    const ledgerBefore = bookingLedger(id);
    await checkBalance(f.pupil, 10, 0);
    await checkBalance(f.educator, 10, 0);
    const suffix = randomUUID().replaceAll('-', '');
    const sequence = `qa_seen_${suffix}`;
    const func = `qa_fail_${suffix}`;
    const trigger = `qa_trigger_${suffix}`;
    sql(`BEGIN;
      CREATE SEQUENCE ${sequence};
      CREATE FUNCTION ${func}() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM nextval('${sequence}');
          RAISE EXCEPTION 'QA forced confirmation failure' USING ERRCODE = 'check_violation';
          RETURN NULL;
        END;
      $$;
      CREATE CONSTRAINT TRIGGER ${trigger} AFTER ${event} ON ${table}
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (${condition(id)})
        EXECUTE FUNCTION ${func}();
      COMMIT;`);
    try {
      await action(f.educator, id, 'confirm', 'failure');
      assert.equal(sql(`SELECT is_called FROM ${sequence};`), 't', 'The database fault must actually fire');
      assert.deepEqual(dbBooking(id), original);
      assert.deepEqual(bookingLedger(id), ledgerBefore);
      assert.equal((await getBooking(f.pupil, id)).status, 'PENDING');
      await checkBalance(f.pupil, 10, 0);
      await checkBalance(f.educator, 10, 0);
    } finally {
      sql(`DROP TRIGGER ${trigger} ON ${table}; DROP FUNCTION ${func}(); DROP SEQUENCE ${sequence};`);
    }
    await confirm(f); // Same booking succeeds once the fault has been removed.
  });
}
