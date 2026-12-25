ALTER TABLE `song_lyrics` ADD `source` text DEFAULT 'lrclib' NOT NULL;--> statement-breakpoint
ALTER TABLE `song_lyrics` ADD `karamoe_kid` text;--> statement-breakpoint
ALTER TABLE `song_lyrics` ADD `karaoke_ass` text;--> statement-breakpoint
ALTER TABLE `song_lyrics` ADD `karamoe_checked_at` integer;