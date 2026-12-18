CREATE TABLE `climate` (
	`id` integer PRIMARY KEY NOT NULL,
	`place` text NOT NULL,
	`weather` text NOT NULL,
	`refreshed` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `portfolio` (
	`id` integer PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`revision` integer NOT NULL
);
