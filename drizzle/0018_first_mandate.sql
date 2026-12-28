CREATE TABLE `authorization_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`authorization_id` text NOT NULL,
	`filename` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`content` blob NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`authorization_id`) REFERENCES `authorizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `authorization_documents_auth_idx` ON `authorization_documents` (`authorization_id`);--> statement-breakpoint
ALTER TABLE `campaigns` ADD `nominative_results` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Existing campaigns keep the behaviour they were created with.
UPDATE `campaigns` SET `nominative_results` = 1;--> statement-breakpoint
-- People already anonymized: the bounce text may still hold their address, and the token links back to their mailbox.
UPDATE `campaign_recipients` SET `send_error` = NULL, `token` = 'erased-' || lower(hex(randomblob(24))) WHERE `target_id` IN (SELECT `id` FROM `targets` WHERE `anonymized_at` IS NOT NULL);
