<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface SystemUpdateRecord
{
    public function id(): int;

    public function status(): string;

    public function version(): ?string;

    public function fromVersion(): ?string;

    public function checksum(): ?string;

    public function artifactPath(): ?string;

    /** @return array<string, mixed> */
    public function manifest(): array;

    /** @param array<string, mixed> $attributes */
    public function persist(array $attributes): void;

    /** @param array<string, mixed> $context */
    public function appendLog(string $message, array $context = []): void;
}
