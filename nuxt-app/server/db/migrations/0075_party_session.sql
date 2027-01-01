CREATE TABLE `party_session` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text,
	`played_at` integer DEFAULT (unixepoch()) NOT NULL,
	`data` text NOT NULL
);
