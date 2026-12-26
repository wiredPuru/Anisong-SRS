CREATE TABLE `party_endless_preset` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`settings` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `party_endless_preset_name_unique` ON `party_endless_preset` (`name`);