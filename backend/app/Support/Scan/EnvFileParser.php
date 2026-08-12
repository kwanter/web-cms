<?php

declare(strict_types=1);

namespace App\Support\Scan;

/**
 * Parses environment file content into key-value pairs.
 *
 * Shared by the scan services so env parsing lives in one place.
 */
final class EnvFileParser
{
    /**
     * Parse environment file content into key-value pairs.
     *
     * @param  string  $content  Raw .env / .env.example content
     * @return array<string, string> Environment variables
     */
    public static function parse(string $content): array
    {
        $vars = [];

        foreach (explode("\n", $content) as $line) {
            $line = trim($line);

            if (empty($line) || str_starts_with($line, '#')) {
                continue;
            }

            $parts = explode('=', $line, 2);

            if (count($parts) === 2) {
                $vars[trim($parts[0])] = trim($parts[1]);
            }
        }

        return $vars;
    }
}
