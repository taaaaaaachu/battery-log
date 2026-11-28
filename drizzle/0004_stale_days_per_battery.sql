ALTER TABLE `batteries` ADD `stale_days` integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `stale_days`;