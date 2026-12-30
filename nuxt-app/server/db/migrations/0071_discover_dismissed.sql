CREATE TABLE `discover_dismissed` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ann_song_id` integer NOT NULL,
	`song` text NOT NULL,
	`dismissed_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `discover_dismissed_ann_song_id_unique` ON `discover_dismissed` (`ann_song_id`);