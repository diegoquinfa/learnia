-- Keep the newest active preference per owner/scope/course/topic; older duplicates are superseded, never deleted.
UPDATE `memories` SET `status` = 'superseded'
WHERE `kind` = 'preference' AND `status` = 'active' AND EXISTS (
	SELECT 1 FROM `memories` AS `newer`
	WHERE `newer`.`user_id` = `memories`.`user_id`
		AND `newer`.`scope` = `memories`.`scope`
		AND ifnull(`newer`.`course_id`, '') = ifnull(`memories`.`course_id`, '')
		AND `newer`.`topic_key` = `memories`.`topic_key`
		AND `newer`.`kind` = 'preference'
		AND `newer`.`status` = 'active'
		AND (`newer`.`updated_at` > `memories`.`updated_at`
			OR (`newer`.`updated_at` = `memories`.`updated_at` AND `newer`.`id` > `memories`.`id`))
);--> statement-breakpoint
CREATE UNIQUE INDEX `memories_active_preference_idx` ON `memories` (`user_id`,`scope`,ifnull(`course_id`, ''),`topic_key`) WHERE `kind` = 'preference' AND `status` = 'active';--> statement-breakpoint
ALTER TABLE `memory_revisions` ADD `source_event_id` text;--> statement-breakpoint
CREATE INDEX `memory_revisions_user_source_event_idx` ON `memory_revisions` (`user_id`,`source_event_id`);
