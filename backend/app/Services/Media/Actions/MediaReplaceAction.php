<?php

declare(strict_types=1);

namespace App\Services\Media\Actions;

use App\Models\MediaFile;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Swaps the on-disk file backing a MediaFile inside one transaction.
 *
 * Ticket-11: the target disk is chosen from verified replacement content
 * (sniffed MIME or the %PDF- magic), mirroring MediaUploadAction — verified
 * PDFs are stored only on the private local disk, and a PDF replaced by a
 * non-PDF restores public delivery. The old bytes are deleted from their
 * original disk only after the update commits, and a failed swap removes the
 * stored replacement so no orphan (public or private) is left behind.
 */
class MediaReplaceAction
{
    public function execute(MediaFile $mediaFile, UploadedFile $file, bool $keepMetadata): MediaFile
    {
        $looksPdf = $file->getMimeType() === 'application/pdf'
            || str_starts_with($this->magicPrefix($file), '%PDF-');
        $targetDisk = $looksPdf ? 'local' : 'public';
        $directory = 'media/'.date('Y/m');

        $updateData = [
            'size' => $file->getSize(),
            // A verified PDF keeps the PDF MIME even when the sniffed type
            // disagrees (misleading suffix), so the delivery route and the
            // resolver recognize the replacement.
            'mime_type' => $looksPdf ? 'application/pdf' : $file->getMimeType(),
            'disk' => $targetDisk,
        ];

        if (! $keepMetadata) {
            $updateData['alt_text'] = null;
            $updateData['description'] = null;
        }

        // Use getOriginal() so the delete targets the persisted values, not
        // in-memory attributes that may already describe the replacement.
        // See laravel-review-anti-slop-bugs.md pattern #2.
        $oldPath = $mediaFile->getOriginal('path');
        $oldDisk = (string) $mediaFile->getOriginal('disk');

        $newPath = null;
        try {
            DB::transaction(function () use ($mediaFile, $file, $targetDisk, $directory, $updateData, &$newPath): void {
                $newPath = $this->storeReplacement($file, $targetDisk, $directory);

                $updateData['path'] = $newPath;
                $mediaFile->update($updateData);
            });
        } catch (Throwable $exception) {
            if ($newPath !== null && Storage::disk($targetDisk)->exists($newPath)) {
                Storage::disk($targetDisk)->delete($newPath);
            }

            throw $exception;
        }

        // Remove the old bytes only after the row commits to the replacement:
        // deleting inside the transaction would leave the rolled-back record
        // pointing at deleted bytes if the commit itself failed.
        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk($oldDisk)->delete($oldPath);
        }

        return $mediaFile->fresh()->load('uploader:id,name');
    }

    /** Read only the signature prefix — replacements can be tens of MB. */
    private function magicPrefix(UploadedFile $file): string
    {
        $stream = @fopen($file->getPathname(), 'rb');
        if ($stream === false) {
            return '';
        }

        try {
            $prefix = fread($stream, 5);
        } finally {
            fclose($stream);
        }

        return is_string($prefix) ? $prefix : '';
    }

    private function storeReplacement(UploadedFile $file, string $disk, string $directory): string
    {
        if ($disk !== 'local') {
            $path = $file->store($directory, $disk);

            if ($path === false) {
                throw new RuntimeException('Unable to store replaced media.');
            }

            return $path;
        }

        // Private PDFs must not collide with any public asset path, so the
        // candidate name is checked against both disks before storing.
        $candidate = $file->hashName($directory);
        for ($attempt = 0; $attempt < 5; $attempt++) {
            if (! Storage::disk('public')->exists($candidate)
                && ! Storage::disk('local')->exists($candidate)) {
                break;
            }

            $candidate = $directory.'/'.Str::random(40).'.'.$file->extension();
        }

        if (Storage::disk('public')->exists($candidate)
            || Storage::disk('local')->exists($candidate)) {
            throw new RuntimeException('Unable to allocate a safe PDF path.');
        }

        $path = $file->storeAs($directory, basename($candidate), $disk);

        if ($path === false) {
            throw new RuntimeException('Unable to store replaced media.');
        }

        return $path;
    }
}
