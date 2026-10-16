<?php

declare(strict_types=1);

namespace App\Services\Media\Actions;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/** Owns the generated poster files stored for gallery video thumbnails. */
final class GalleryThumbnailStorage
{
    private const DIRECTORY = 'gallery/thumbnails';

    public function store(UploadedFile $file): string
    {
        $path = $file->store(self::DIRECTORY, 'public');

        if (! is_string($path) || $path === '') {
            throw new RuntimeException('Unable to store gallery thumbnail.');
        }

        return $path;
    }

    /** Delete only files created by this storage helper; preserve legacy paths. */
    public function deleteManaged(?string $path): void
    {
        if (! $this->isManagedPath($path)) {
            return;
        }

        Storage::disk('public')->delete($path);
    }

    /** The generated path namespace cannot be selected by an API caller. */
    public function isReservedPath(?string $path): bool
    {
        return is_string($path) && str_starts_with($path, self::DIRECTORY.'/');
    }

    private function isManagedPath(?string $path): bool
    {
        if (! $this->isReservedPath($path)) {
            return false;
        }

        $filename = substr($path, strlen(self::DIRECTORY) + 1);
        if ($filename === '' || str_contains($filename, '/') || str_contains($filename, '..')) {
            return false;
        }

        return in_array(strtolower(pathinfo($filename, PATHINFO_EXTENSION)), ['jpg', 'jpeg', 'png', 'webp'], true);
    }
}
