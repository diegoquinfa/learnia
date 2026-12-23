CREATE TABLE `memory_events` (
	`user_id` text NOT NULL,
	`source_event_id` text NOT NULL,
	`memory_id` text NOT NULL,
	FOREIGN KEY (`memory_id`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memory_events_owner_source_idx` ON `memory_events` (`user_id`,`source_event_id`);--> statement-breakpoint
CREATE INDEX `memory_events_memory_idx` ON `memory_events` (`memory_id`);--> statement-breakpoint
INSERT INTO memory_events (user_id, source_event_id, memory_id)
SELECT user_id, source_event_id, id FROM memories WHERE source_event_id IS NOT NULL;--> statement-breakpoint
INSERT OR IGNORE INTO memory_events (user_id, source_event_id, memory_id)
SELECT user_id, source_event_id, memory_id FROM memory_revisions
WHERE source_event_id IS NOT NULL ORDER BY created_at DESC, id DESC;
