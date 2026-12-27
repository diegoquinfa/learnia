CREATE TABLE `ai_usage_hourly` (
	`bucket_hour` text NOT NULL,
	`user_id` text NOT NULL,
	`key_source` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`feature` text NOT NULL,
	`course_id` text DEFAULT '' NOT NULL,
	`lesson_id` text DEFAULT '' NOT NULL,
	`request_count` integer DEFAULT 0 NOT NULL,
	`conversation_count` integer DEFAULT 0 NOT NULL,
	`prompt_tokens` integer DEFAULT 0 NOT NULL,
	`completion_tokens` integer DEFAULT 0 NOT NULL,
	`total_tokens` integer DEFAULT 0 NOT NULL,
	`estimated_cost_micro_usd` integer DEFAULT 0 NOT NULL,
	`priced_request_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`bucket_hour`, `user_id`, `key_source`, `provider`, `model`, `feature`, `course_id`, `lesson_id`)
);
--> statement-breakpoint
CREATE INDEX `ai_usage_hourly_bucket_idx` ON `ai_usage_hourly` (`bucket_hour`);--> statement-breakpoint
CREATE INDEX `ai_usage_hourly_user_bucket_idx` ON `ai_usage_hourly` (`user_id`,`bucket_hour`);--> statement-breakpoint
CREATE INDEX `ai_usage_hourly_course_bucket_idx` ON `ai_usage_hourly` (`course_id`,`bucket_hour`);