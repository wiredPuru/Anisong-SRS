CREATE TABLE `party_stat_change` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`field` text NOT NULL,
	`amount` real NOT NULL,
	`label` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `party_stat_change_kind_key_field_unique` ON `party_stat_change` (`kind`,`key`,`field`);--> statement-breakpoint
CREATE TABLE `party_stat_name` (
	`key` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`target` text NOT NULL
);
