CREATE TABLE `contact_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`topic` text NOT NULL,
	`message` text NOT NULL,
	`reply_email` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `contact_messages_created_at_idx` ON `contact_messages` (`created_at`);