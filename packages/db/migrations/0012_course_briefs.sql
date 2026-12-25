CREATE TABLE `course_briefs` (
	`course_id` text PRIMARY KEY NOT NULL,
	`brief` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `lessons` ADD `objective` text DEFAULT '' NOT NULL;