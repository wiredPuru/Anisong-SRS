CREATE TABLE `deck_track` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`schedule` text NOT NULL,
	`card_id` integer NOT NULL,
	`criterion` text NOT NULL,
	`box` integer NOT NULL,
	`streak` integer NOT NULL,
	`next_review_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `card`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `deck_track_unique` ON `deck_track` (`schedule`,`card_id`,`criterion`);--> statement-breakpoint
ALTER TABLE `my_deck` ADD `own_schedule` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `review_log` ADD `schedule` text;