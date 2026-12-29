-- Each thing to learn has its own schedule now. A combination such as
-- title+artist had one of its own, where a pass meant all of it was known, so
-- its progress moves to every part that is not already further along.
UPDATE `card` SET (`box`, `streak`, `next_review_at`) = (
  SELECT max(t.`box`), t.`streak`, t.`next_review_at` FROM `card_track` t WHERE t.`card_id` = `card`.`id` AND t.`criterion` LIKE 'title+%'
) WHERE EXISTS (
  SELECT 1 FROM `card_track` t WHERE t.`card_id` = `card`.`id` AND t.`criterion` LIKE 'title+%' AND t.`box` > `card`.`box`
);--> statement-breakpoint
INSERT INTO `card_track` (`card_id`, `criterion`, `box`, `streak`, `next_review_at`)
SELECT t.`card_id`, part.`name`, max(t.`box`), t.`streak`, t.`next_review_at`
FROM `card_track` t JOIN (SELECT 'song' AS `name` UNION ALL SELECT 'slot' UNION ALL SELECT 'artist') part
  ON '+' || t.`criterion` || '+' LIKE '%+' || part.`name` || '+%'
WHERE t.`criterion` LIKE '%+%'
GROUP BY t.`card_id`, part.`name`
ON CONFLICT (`card_id`, `criterion`) DO UPDATE SET `box` = excluded.`box`, `streak` = excluded.`streak`, `next_review_at` = excluded.`next_review_at`
WHERE excluded.`box` > `card_track`.`box`;--> statement-breakpoint
DELETE FROM `card_track` WHERE `criterion` LIKE '%+%';
