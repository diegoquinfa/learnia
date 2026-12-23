CREATE TABLE `flashcards` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`source_event_id` text NOT NULL,
	`front` text NOT NULL,
	`back` text NOT NULL,
	`concept` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `flashcards_user_source_event_idx` ON `flashcards` (`user_id`,`source_event_id`);--> statement-breakpoint
CREATE INDEX `flashcards_user_course_lesson_idx` ON `flashcards` (`user_id`,`course_id`,`lesson_id`);--> statement-breakpoint
CREATE TABLE `practice_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`concept` text NOT NULL,
	`source_event_id` text NOT NULL,
	`activity_mode` text NOT NULL,
	`exercise_type` text NOT NULL,
	`outcome` text NOT NULL,
	`hint_used` integer DEFAULT false NOT NULL,
	`scored` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `practice_evidence_user_source_event_idx` ON `practice_evidence` (`user_id`,`source_event_id`);--> statement-breakpoint
CREATE INDEX `practice_evidence_user_course_lesson_idx` ON `practice_evidence` (`user_id`,`course_id`,`lesson_id`);