CREATE TABLE `pending_charges` (
	`id` text PRIMARY KEY NOT NULL,
	`battery_id` text NOT NULL,
	`scanned_at` integer NOT NULL,
	FOREIGN KEY (`battery_id`) REFERENCES `batteries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pending_charges_battery_idx` ON `pending_charges` (`battery_id`,`scanned_at`);