CREATE TABLE `review_skips` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text,
	`concept` text NOT NULL,
	`skipped_until` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `review_skips_user_course_concept_idx` ON `review_skips` (`user_id`,`course_id`,`concept`);--> statement-breakpoint
CREATE INDEX `review_skips_user_course_skipped_until_idx` ON `review_skips` (`user_id`,`course_id`,`skipped_until`);