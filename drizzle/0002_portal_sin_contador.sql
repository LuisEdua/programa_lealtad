ALTER TABLE "portal_accounts" DROP CONSTRAINT "portal_accounts_failed_attempts_check";--> statement-breakpoint
ALTER TABLE "portal_accounts" DROP COLUMN "failed_attempts";--> statement-breakpoint
ALTER TABLE "portal_accounts" DROP COLUMN "locked_until";