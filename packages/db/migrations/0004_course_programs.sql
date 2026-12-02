CREATE TABLE `program_members` (
	`program_id` text NOT NULL,
	`user_id` text NOT NULL,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`program_id`, `user_id`),
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `program_members_user_idx` ON `program_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `programs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_by_user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `courses` ADD `program_id` text REFERENCES programs(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `courses` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `courses_program_idx` ON `courses` (`program_id`);--> statement-breakpoint
ALTER TABLE `invites` ADD `program_id` text REFERENCES programs(id) ON DELETE cascade;--> statement-breakpoint
CREATE VIEW `course_access` AS 
  SELECT course_id, user_id, role, can_invite, joined_at, 0 AS via_program
  FROM course_members
  UNION ALL
  SELECT c.id, pm.user_id, 'student', 0, pm.joined_at, 1
  FROM program_members pm
  INNER JOIN courses c ON c.program_id = pm.program_id
  WHERE NOT EXISTS (
    SELECT 1 FROM course_members cm
    WHERE cm.course_id = c.id AND cm.user_id = pm.user_id
  )
;