<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Throwable;

final class ScanException extends Exception
{
    public static function databaseConnectionFailed(string $message, ?Throwable $previous = null): self
    {
        return new self("Database connection failed: {$message}", 1001, $previous);
    }

    public static function queryExecutionFailed(string $query, ?Throwable $previous = null): self
    {
        return new self("Query execution failed: {$query}", 1002, $previous);
    }

    public static function fileAccessFailed(string $path, ?Throwable $previous = null): self
    {
        return new self("Unable to access file: {$path}", 1003, $previous);
    }

    public static function composerCommandFailed(string $command, string $output): self
    {
        return new self("Composer command failed [{$command}]: {$output}", 1004);
    }

    public static function invalidConfiguration(string $message): self
    {
        return new self("Invalid configuration: {$message}", 1005);
    }

    public static function scanFailed(string $scanType, string $reason): self
    {
        return new self("{$scanType} scan failed: {$reason}", 1006);
    }
}
