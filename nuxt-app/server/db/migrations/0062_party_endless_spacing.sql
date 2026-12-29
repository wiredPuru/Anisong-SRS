CREATE TABLE `anime_relation` (
	`ani_list_id` integer PRIMARY KEY NOT NULL,
	`related` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `party_endless_play` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ani_list_id` integer,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`played_at` integer DEFAULT (unixepoch()) NOT NULL
);
