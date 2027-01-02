ALTER TABLE `deck` ADD `list_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `deck_list_key_unique` ON `deck` (`list_key`);