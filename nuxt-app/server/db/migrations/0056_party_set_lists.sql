CREATE TABLE `party_set_list` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `party_set_list_name_unique` ON `party_set_list` (`name`);--> statement-breakpoint
CREATE TABLE `party_set_song` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`set_list_id` integer NOT NULL,
	`position` integer NOT NULL,
	`card_id` integer,
	`song` text NOT NULL,
	FOREIGN KEY (`set_list_id`) REFERENCES `party_set_list`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`card_id`) REFERENCES `card`(`id`) ON UPDATE no action ON DELETE set null
);
