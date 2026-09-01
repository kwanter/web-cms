<?php

declare(strict_types=1);

namespace App\Support;

class SafeFilename
{
    private const MAX_LENGTH = 100;

    /**
     * Sanitize a client-supplied filename for storage/zip-entry use:
     * basename (no path traversal), dangerous chars collapsed to `_`,
     * no leading dots, and a length cap with an extension-preserving
     * `file` fallback.
     */
    public static function normalize(?string $name): string
    {
        $name = basename(trim((string) $name));
        $name = preg_replace('/[^\w\-. ]+/', '_', $name) ?? '';
        $name = preg_replace('/_{2,}/', '_', $name) ?? '';
        $name = trim($name, '._');

        if ($name === '' || strlen($name) > self::MAX_LENGTH) {
            $extension = pathinfo($name, PATHINFO_EXTENSION);

            return $extension !== '' ? 'file.'.strtolower(substr($extension, 0, 10)) : 'file';
        }

        return $name;
    }
}
