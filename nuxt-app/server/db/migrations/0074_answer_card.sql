ALTER TABLE `media_library_settings` ADD `after_answer` text DEFAULT 'details' NOT NULL;--> statement-breakpoint
ALTER TABLE `media_library_settings` ADD `answer_card_theme` text DEFAULT 'match' NOT NULL;--> statement-breakpoint
UPDATE `media_library_settings` SET `after_answer` = 'bar' WHERE `show_details_on_reveal` = 0;