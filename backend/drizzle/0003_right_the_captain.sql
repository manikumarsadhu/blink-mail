CREATE TABLE `custom_domains` (
	`id` text PRIMARY KEY NOT NULL,
	`domain` text NOT NULL,
	`owner_token_hash` text NOT NULL,
	`verification_token` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`is_private` integer DEFAULT true NOT NULL,
	`verified_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_domains_domain_uidx` ON `custom_domains` (`domain`);--> statement-breakpoint
CREATE INDEX `custom_domains_owner_idx` ON `custom_domains` (`owner_token_hash`);--> statement-breakpoint
CREATE INDEX `custom_domains_status_idx` ON `custom_domains` (`status`);