CREATE TABLE `discover_play` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ann_song_id` integer NOT NULL,
	`song` text NOT NULL,
	`played_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `discover_play_ann_song_id_unique` ON `discover_play` (`ann_song_id`);