CREATE TABLE `series_themes` (
	`ani_list_id` integer PRIMARY KEY NOT NULL,
	`shows` text NOT NULL,
	`names` text NOT NULL,
	`complete` integer NOT NULL,
	`fetched_at` integer NOT NULL
);
