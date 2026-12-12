-- Keep the newest active thread per learner and lesson; older duplicates stay as archived history.
UPDATE `tutor_threads` SET `status` = 'archived'
WHERE `status` = 'active' AND EXISTS (
	SELECT 1 FROM `tutor_threads` AS `newer`
	WHERE `newer`.`user_id` = `tutor_threads`.`user_id`
		AND `newer`.`course_id` = `tutor_threads`.`course_id`
		AND `newer`.`lesson_id` = `tutor_threads`.`lesson_id`
		AND `newer`.`status` = 'active'
		AND (`newer`.`created_at` > `tutor_threads`.`created_at`
			OR (`newer`.`created_at` = `tutor_threads`.`created_at` AND `newer`.`id` > `tutor_threads`.`id`))
);--> statement-breakpoint
-- Renumber positions densely per thread in their existing order, so racing appends' duplicates survive.
UPDATE `tutor_thread_messages` SET `position` = `ranked`.`rn`
FROM (
	SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `thread_id` ORDER BY `position`, `created_at`, `id`) - 1 AS `rn`
	FROM `tutor_thread_messages`
) AS `ranked`
WHERE `ranked`.`id` = `tutor_thread_messages`.`id` AND `tutor_thread_messages`.`position` <> `ranked`.`rn`;--> statement-breakpoint
ALTER TABLE `tutor_thread_messages` ADD `turn_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `tutor_threads_one_active_idx` ON `tutor_threads` (`user_id`,`course_id`,`lesson_id`) WHERE "tutor_threads"."status" = 'active';--> statement-breakpoint
DROP INDEX `tutor_thread_messages_thread_position_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `tutor_thread_messages_thread_position_idx` ON `tutor_thread_messages` (`thread_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `tutor_thread_messages_thread_turn_role_idx` ON `tutor_thread_messages` (`thread_id`,`turn_id`,`role`) WHERE "tutor_thread_messages"."turn_id" is not null;
