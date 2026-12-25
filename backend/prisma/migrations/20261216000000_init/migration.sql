-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('google', 'github');

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');

-- CreateEnum
CREATE TYPE "WalletKind" AS ENUM ('USER', 'PLATFORM');

-- CreateEnum
CREATE TYPE "LedgerAccount" AS ENUM ('AVAILABLE', 'HELD');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('WELCOME_GRANT', 'ESCROW_HOLD', 'ESCROW_RELEASE', 'ESCROW_REFUND', 'CONTENT_REWARD', 'ADMIN_CORRECTION');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'ADMIN', 'SYSTEM');

-- CreateEnum
CREATE TYPE "LessonLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'DISPUTED');

-- CreateEnum
CREATE TYPE "DisputeReason" AS ENUM ('EDUCATOR_ABSENT', 'LESSON_NOT_DELIVERED', 'OTHER');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'RESOLVED_REFUND', 'RESOLVED_RELEASE');

-- CreateEnum
CREATE TYPE "DisputeDecision" AS ENUM ('RESOLVED_REFUND', 'RESOLVED_RELEASE', 'NO_SHOW');

-- CreateTable
CREATE TABLE "users" (
    "id" VARCHAR(64) NOT NULL,
    "email" VARCHAR(320),
    "display_name" VARCHAR(100) NOT NULL DEFAULT '',
    "bio" TEXT,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "provider" "AuthProvider" NOT NULL,
    "provider_subject" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_slots" (
    "id" VARCHAR(64) NOT NULL,
    "user_id" VARCHAR(64) NOT NULL,
    "day_of_week" "DayOfWeek" NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,

    CONSTRAINT "availability_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" VARCHAR(64) NOT NULL,
    "user_id" VARCHAR(64),
    "kind" "WalletKind" NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_transactions" (
    "id" VARCHAR(64) NOT NULL,
    "sequence" SERIAL NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "unique_key" VARCHAR(128) NOT NULL,
    "booking_id" VARCHAR(64),
    "created_by" "ActorType" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" VARCHAR(64) NOT NULL,
    "transaction_id" VARCHAR(64) NOT NULL,
    "wallet_id" VARCHAR(64) NOT NULL,
    "account" "LedgerAccount" NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lessons" (
    "id" VARCHAR(64) NOT NULL,
    "educator_id" VARCHAR(64) NOT NULL,
    "subject" VARCHAR(100) NOT NULL,
    "level" "LessonLevel" NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" VARCHAR(64) NOT NULL,
    "lesson_id" VARCHAR(64) NOT NULL,
    "pupil_id" VARCHAR(64) NOT NULL,
    "educator_id" VARCHAR(64) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "token_cost" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "meeting_link" VARCHAR(500),
    "dispute_deadline" TIMESTAMPTZ(3),
    "reminder_sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disputes" (
    "id" VARCHAR(64) NOT NULL,
    "booking_id" VARCHAR(64) NOT NULL,
    "reason" "DisputeReason" NOT NULL,
    "details" TEXT,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "decision" "DisputeDecision",
    "note" TEXT,
    "resolved_by" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ratings" (
    "id" VARCHAR(64) NOT NULL,
    "booking_id" VARCHAR(64) NOT NULL,
    "rater_id" VARCHAR(64) NOT NULL,
    "ratee_id" VARCHAR(64) NOT NULL,
    "score" SMALLINT NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" VARCHAR(64) NOT NULL,
    "booking_id" VARCHAR(64) NOT NULL,
    "sender_id" VARCHAR(64) NOT NULL,
    "text" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" VARCHAR(64) NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" VARCHAR(64),
    "target_type" VARCHAR(50) NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_provider_provider_subject_key" ON "users"("provider", "provider_subject");

-- CreateIndex
CREATE INDEX "availability_slots_user_id_idx" ON "availability_slots"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_sequence_key" ON "ledger_transactions"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_unique_key_key" ON "ledger_transactions"("unique_key");

-- CreateIndex
CREATE INDEX "ledger_transactions_booking_id_idx" ON "ledger_transactions"("booking_id");

-- CreateIndex
CREATE INDEX "ledger_entries_transaction_id_idx" ON "ledger_entries"("transaction_id");

-- CreateIndex
CREATE INDEX "ledger_entries_wallet_id_account_idx" ON "ledger_entries"("wallet_id", "account");

-- CreateIndex
CREATE INDEX "lessons_subject_level_price_idx" ON "lessons"("subject", "level", "price");

-- CreateIndex
CREATE INDEX "lessons_educator_id_idx" ON "lessons"("educator_id");

-- CreateIndex
CREATE INDEX "bookings_status_dispute_deadline_idx" ON "bookings"("status", "dispute_deadline");

-- CreateIndex
CREATE INDEX "bookings_pupil_id_idx" ON "bookings"("pupil_id");

-- CreateIndex
CREATE INDEX "bookings_educator_id_idx" ON "bookings"("educator_id");

-- CreateIndex
CREATE UNIQUE INDEX "disputes_booking_id_key" ON "disputes"("booking_id");

-- CreateIndex
CREATE INDEX "disputes_status_idx" ON "disputes"("status");

-- CreateIndex
CREATE INDEX "ratings_ratee_id_idx" ON "ratings"("ratee_id");

-- CreateIndex
CREATE UNIQUE INDEX "ratings_booking_id_rater_id_key" ON "ratings"("booking_id", "rater_id");

-- CreateIndex
CREATE INDEX "messages_booking_id_created_at_idx" ON "messages"("booking_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_idx" ON "audit_logs"("target_type", "target_id");

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_educator_id_fkey" FOREIGN KEY ("educator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_pupil_id_fkey" FOREIGN KEY ("pupil_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_educator_id_fkey" FOREIGN KEY ("educator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_rater_id_fkey" FOREIGN KEY ("rater_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_ratee_id_fkey" FOREIGN KEY ("ratee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Business rules enforced by the database (data-model.md §2.1).
-- Prisma cannot describe these, so they are written by hand.
-- ---------------------------------------------------------------------------

-- Check constraints
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_range_check" CHECK ("end_time" > "start_time");
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_kind_owner_check" CHECK (("kind" = 'PLATFORM') = ("user_id" IS NULL));
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_amount_check" CHECK ("amount" <> 0);
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_duration_check" CHECK ("duration_minutes" BETWEEN 15 AND 180);
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_price_check" CHECK ("price" >= 1);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_time_range_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_token_cost_check" CHECK ("token_cost" >= 1);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_participants_check" CHECK ("pupil_id" <> "educator_id");
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_decision_check" CHECK (("status" = 'OPEN') = ("decision" IS NULL));
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_score_check" CHECK ("score" BETWEEN 1 AND 5);
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_participants_check" CHECK ("rater_id" <> "ratee_id");

-- Only one platform wallet, the source of welcome grants and content rewards (BR-04)
CREATE UNIQUE INDEX "wallets_single_platform_key" ON "wallets"("kind") WHERE "kind" = 'PLATFORM';

-- Two active bookings cannot take the same slot of an educator (SLOT_UNAVAILABLE)
CREATE UNIQUE INDEX "bookings_active_slot_key" ON "bookings"("educator_id", "starts_at")
  WHERE "status" IN ('PENDING', 'CONFIRMED', 'DISPUTED');

-- Append-only ledger and audit log (BR-03): rows are never changed or deleted.
-- A correction is a new ADMIN_CORRECTION transaction.
CREATE FUNCTION "reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "ledger_transactions_append_only" BEFORE UPDATE OR DELETE ON "ledger_transactions"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "ledger_entries_append_only" BEFORE UPDATE OR DELETE ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "audit_logs_append_only" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();

-- Entries are written one wallet at a time: lock the wallet row so two database
-- transactions cannot both pass the balance check below for the same wallet.
CREATE FUNCTION "lock_ledger_wallet"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "wallets" WHERE "id" = NEW."wallet_id" FOR UPDATE;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ledger_entries_lock_wallet" BEFORE INSERT ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION "lock_ledger_wallet"();

-- Checked at COMMIT, after all entries of a transaction are written:
-- 1. the entries of a ledger transaction add up to zero, so tokens are never
--    created or lost (BR-04);
-- 2. a user wallet never has a negative AVAILABLE or HELD balance (BR-02).
CREATE FUNCTION "check_ledger_entry"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  entry_count integer;
  entry_sum bigint;
  wallet_kind "WalletKind";
  balance bigint;
BEGIN
  SELECT count(*), coalesce(sum("amount"), 0) INTO entry_count, entry_sum
    FROM "ledger_entries" WHERE "transaction_id" = NEW."transaction_id";
  IF entry_count < 2 OR entry_sum <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced (% entries, sum %)',
      NEW."transaction_id", entry_count, entry_sum
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT "kind" INTO wallet_kind FROM "wallets" WHERE "id" = NEW."wallet_id";
  IF wallet_kind = 'USER' THEN
    SELECT coalesce(sum("amount"), 0) INTO balance
      FROM "ledger_entries" WHERE "wallet_id" = NEW."wallet_id" AND "account" = NEW."account";
    IF balance < 0 THEN
      RAISE EXCEPTION 'wallet % would have a negative % balance (%)',
        NEW."wallet_id", NEW."account", balance
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "ledger_entries_check" AFTER INSERT ON "ledger_entries"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "check_ledger_entry"();
