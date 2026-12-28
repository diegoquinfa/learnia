CREATE TABLE `package_installations` (
	`installer_user_id` text NOT NULL,
	`install_id` text NOT NULL,
	`course_id` text,
	`program_id` text,
	`program_course_ids_json` text,
	`preview_digest` text NOT NULL,
	`allow_duplicate` integer DEFAULT false NOT NULL,
	`content_digest` text NOT NULL,
	`package_id` text,
	`schema_version` integer NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`installed_at` integer NOT NULL,
	PRIMARY KEY(`installer_user_id`, `install_id`),
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `package_installations_course_id_unique` ON `package_installations` (`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `package_installations_program_id_unique` ON `package_installations` (`program_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `package_installations_default_dup_idx` ON `package_installations` (`installer_user_id`,`content_digest`) WHERE allow_duplicate = 0;--> statement-breakpoint
CREATE INDEX `package_installations_digest_idx` ON `package_installations` (`installer_user_id`,`content_digest`);--> statement-breakpoint
ALTER TABLE `courses` ADD `source_key` text;--> statement-breakpoint
ALTER TABLE `lessons` ADD `source_key` text;--> statement-breakpoint
ALTER TABLE `modules` ADD `source_key` text;