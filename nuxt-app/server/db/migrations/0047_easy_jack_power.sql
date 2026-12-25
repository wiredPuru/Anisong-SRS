CREATE TABLE `song_lyrics` (
	`song_id` integer PRIMARY KEY NOT NULL,
	`lrclib_id` integer,
	`synced_lyrics` text,
	`plain_lyrics` text,
	`duration` real,
	`offset_ms` integer DEFAULT 0 NOT NULL,
	`fetched_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`song_id`) REFERENCES `song`(`id`) ON UPDATE no action ON DELETE cascade
);
