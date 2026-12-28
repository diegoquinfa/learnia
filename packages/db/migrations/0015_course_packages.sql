CREATE TABLE `course_installations` (
	`course_id` text PRIMARY KEY NOT NULL,
	`installer_user_id` text NOT NULL,
	`install_id` text NOT NULL,
	`preview_digest` text NOT NULL,
	`allow_duplicate` integer DEFAULT false NOT NULL,
	`content_digest` text NOT NULL,
	`package_id` text,
	`schema_version` integer NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`installed_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `course_installations_install_idx` ON `course_installations` (`installer_user_id`,`install_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `course_installations_default_dup_idx` ON `course_installations` (`installer_user_id`,`content_digest`) WHERE allow_duplicate = 0;--> statement-breakpoint
CREATE INDEX `course_installations_digest_idx` ON `course_installations` (`installer_user_id`,`content_digest`);--> statement-breakpoint
CREATE TABLE `program_installations` (
	`program_id` text PRIMARY KEY NOT NULL,
	`installer_user_id` text NOT NULL,
	`install_id` text NOT NULL,
	`preview_digest` text NOT NULL,
	`allow_duplicate` integer DEFAULT false NOT NULL,
	`content_digest` text NOT NULL,
	`package_id` text,
	`schema_version` integer NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`installed_at` integer NOT NULL,
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `program_installations_install_idx` ON `program_installations` (`installer_user_id`,`install_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `program_installations_default_dup_idx` ON `program_installations` (`installer_user_id`,`content_digest`) WHERE allow_duplicate = 0;--> statement-breakpoint
CREATE INDEX `program_installations_digest_idx` ON `program_installations` (`installer_user_id`,`content_digest`);--> statement-breakpoint
ALTER TABLE `courses` ADD `source_key` text;--> statement-breakpoint
ALTER TABLE `lessons` ADD `source_key` text;--> statement-breakpoint
ALTER TABLE `modules` ADD `source_key` text;