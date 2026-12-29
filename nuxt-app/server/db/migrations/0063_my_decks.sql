CREATE TABLE `my_deck` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`ref_id` integer NOT NULL,
	`new_cards_per_day` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `my_deck_unique` ON `my_deck` (`type`,`ref_id`);