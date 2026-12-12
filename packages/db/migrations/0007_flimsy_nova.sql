CREATE TABLE `memories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`scope` text NOT NULL,
	`course_id` text,
	`lesson_id` text,
	`kind` text NOT NULL,
	`topic_key` text NOT NULL,
	`content` text NOT NULL,
	`capture_mode` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`source_event_id` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`expires_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memories_user_source_event_idx` ON `memories` (`user_id`,`source_event_id`);--> statement-breakpoint
CREATE INDEX `memories_user_scope_course_status_topic_idx` ON `memories` (`user_id`,`scope`,`course_id`,`status`,`topic_key`);--> statement-breakpoint
CREATE INDEX `memories_user_status_expiry_idx` ON `memories` (`user_id`,`status`,`expires_at`);--> statement-breakpoint
CREATE TABLE `memory_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`memory_id` text NOT NULL,
	`user_id` text NOT NULL,
	`revision` integer NOT NULL,
	`previous_content` text,
	`previous_status` text,
	`action` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`memory_id`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `memory_revisions_memory_revision_idx` ON `memory_revisions` (`memory_id`,`revision`);--> statement-breakpoint
CREATE TABLE `memory_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`memory_enabled` integer DEFAULT false NOT NULL,
	`automatic_capture_enabled` integer DEFAULT false NOT NULL,
	`recall_enabled` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tutor_thread_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`style` text,
	`activity_mode` text,
	`metadata_json` text,
	`position` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`thread_id`) REFERENCES `tutor_threads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tutor_thread_messages_thread_position_idx` ON `tutor_thread_messages` (`thread_id`,`position`);--> statement-breakpoint
CREATE TABLE `tutor_threads` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`title` text NOT NULL,
	`summary` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tutor_threads_user_course_lesson_status_idx` ON `tutor_threads` (`user_id`,`course_id`,`lesson_id`,`status`);