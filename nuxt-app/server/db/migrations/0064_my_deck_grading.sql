DROP INDEX `my_deck_unique`;--> statement-breakpoint
ALTER TABLE `my_deck` ADD `grading_criterion` text DEFAULT 'title' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `my_deck_unique` ON `my_deck` (`type`,`ref_id`,`grading_criterion`);--> statement-breakpoint
-- A created deck already in My decks keeps what it was graded on.
UPDATE `my_deck` SET `grading_criterion` = coalesce((SELECT `deck`.`grading_criterion` FROM `deck` WHERE `deck`.`id` = `my_deck`.`ref_id`), 'title') WHERE `type` = 'created';
