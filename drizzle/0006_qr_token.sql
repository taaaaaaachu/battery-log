-- 既存の行に値を入れるため、いったん空文字を既定値にして足し、id と同じ値を入れる(印刷済みの QR の URL /q/<id> をそのまま使えるように)。
ALTER TABLE `batteries` ADD `qr_token` text NOT NULL DEFAULT '';--> statement-breakpoint
UPDATE `batteries` SET `qr_token` = `id`;--> statement-breakpoint
CREATE UNIQUE INDEX `batteries_qr_token_unique` ON `batteries` (`qr_token`);
