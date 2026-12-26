CREATE TABLE `party_clip_censor` (
	`clip_key` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`boxes` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`scanned_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `party_settings` ADD `censor_auto` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `party_settings` ADD `censor_blur` integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE `party_settings` ADD `censor_model` text DEFAULT 'sonnet' NOT NULL;