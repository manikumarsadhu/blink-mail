CREATE TABLE `admin_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`setting_key` text NOT NULL,
	`setting_value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_settings_key_uidx` ON `admin_settings` (`setting_key`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`email_id` text NOT NULL,
	`original_filename` text NOT NULL,
	`stored_filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`file_size` integer NOT NULL,
	`storage_path` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`email_id`) REFERENCES `emails`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attachments_email_id_idx` ON `attachments` (`email_id`);--> statement-breakpoint
CREATE TABLE `blocked_senders` (
	`id` text PRIMARY KEY NOT NULL,
	`sender_email` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blocked_senders_email_uidx` ON `blocked_senders` (`sender_email`);--> statement-breakpoint
CREATE TABLE `emails` (
	`id` text PRIMARY KEY NOT NULL,
	`inbox_id` text NOT NULL,
	`message_id` text,
	`sender_name` text DEFAULT '' NOT NULL,
	`sender_email` text NOT NULL,
	`recipient_email` text NOT NULL,
	`subject` text DEFAULT '(No Subject)' NOT NULL,
	`text_body` text,
	`html_body` text,
	`raw_storage_path` text NOT NULL,
	`received_at` integer NOT NULL,
	`is_read` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`inbox_id`) REFERENCES `inboxes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `emails_inbox_id_received_at_idx` ON `emails` (`inbox_id`,`received_at`);--> statement-breakpoint
CREATE TABLE `inboxes` (
	`id` text PRIMARY KEY NOT NULL,
	`email_address` text NOT NULL,
	`access_token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inboxes_email_address_uidx` ON `inboxes` (`email_address`);--> statement-breakpoint
CREATE INDEX `inboxes_expires_at_idx` ON `inboxes` (`expires_at`);--> statement-breakpoint
CREATE INDEX `inboxes_status_idx` ON `inboxes` (`status`);