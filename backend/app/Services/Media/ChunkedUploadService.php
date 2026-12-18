<?php

declare(strict_types=1);

namespace App\Services\Media;

use App\Support\AllowedUploads;
use App\Support\SafeFilename;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

/**
 * Manages temporary server-side chunked uploads on the private `local` disk.
 *
 * Staging bytes stay under `storage/app/private/chunked-uploads/{upload_id}`
 * so incomplete or unvalidated uploads are never web-accessible and can be
 * safely assembled across PHP ini and Cloudflare single-request size caps.
 */
final class ChunkedUploadService
{
    public const ROOT_DIR = 'chunked-uploads';

    public const TTL_SECONDS = 7200;

    public const MAX_ACTIVE_SESSIONS_PER_USER = 10;

    private const UUID_PATTERN = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /**
     * Resolve a safe chunk byte size derived from PHP's upload_max_filesize and post_max_size.
     */
    public function resolveChunkSize(?string $phpUploadMax = null, ?string $phpPostMax = null): int
    {
        $uploadRaw = $phpUploadMax ?? (string) ini_get('upload_max_filesize');
        $postRaw = $phpPostMax ?? (string) ini_get('post_max_size');

        $bounds = array_values(array_filter([
            $this->parsePhpSizeToBytes($uploadRaw),
            $this->parsePhpSizeToBytes($postRaw),
        ], static fn (?int $bytes): bool => $bytes !== null && $bytes > 0));

        if ($bounds === []) {
            return AllowedUploads::DEFAULT_CHUNK_BYTES;
        }

        $safeLimit = (int) floor(min($bounds) * 0.75);

        return max(
            AllowedUploads::MIN_CHUNK_BYTES,
            min(AllowedUploads::DEFAULT_CHUNK_BYTES, $safeLimit),
        );
    }

    /**
     * @return list<string>
     */
    public function allowedExtensionsForContext(string $context): array
    {
        return match ($context) {
            'library' => AllowedUploads::extensions('library'),
            'gallery' => AllowedUploads::extensions('gallery'),
            'gallery_batch' => AllowedUploads::extensions('gallery', allowMov: true),
            'replace' => AllowedUploads::replaceExtensions(),
            default => throw new \InvalidArgumentException("Unsupported upload context [{$context}]."),
        };
    }

    /**
     * @return array<int, string>
     */
    public function validationRulesForContext(string $context): array
    {
        $maxRule = 'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB;

        return match ($context) {
            'library' => ['required', 'file', $maxRule, ...AllowedUploads::rules('library')],
            'gallery' => ['required', 'file', $maxRule, ...AllowedUploads::rules('gallery')],
            'gallery_batch' => ['required', 'file', $maxRule, ...AllowedUploads::rules('gallery', allowMov: true)],
            'replace' => ['required', 'file', $maxRule, ...AllowedUploads::replaceRules()],
            default => throw new \InvalidArgumentException("Unsupported upload context [{$context}]."),
        };
    }

    /**
     * Create a private chunked upload staging session.
     *
     * @return array{upload_id: string, chunk_size: int, total_chunks: int, max_file_size: int, expires_at: string}
     */
    public function init(
        int $userId,
        string $filename,
        int $size,
        string $context,
        ?int $replaceMediaFileId = null,
    ): array {
        $this->purgeExpired();

        if ($this->countActiveSessionsForUser($userId) >= self::MAX_ACTIVE_SESSIONS_PER_USER) {
            throw ValidationException::withMessages([
                'filename' => ['Terlalu banyak sesi unggahan aktif. Selesaikan atau batalkan unggahan sebelumnya.'],
            ]);
        }

        $safeName = SafeFilename::normalize($filename);
        $extension = strtolower(pathinfo($safeName, PATHINFO_EXTENSION));
        $allowedExtensions = $this->allowedExtensionsForContext($context);

        if ($extension === '' || ! in_array($extension, $allowedExtensions, true)) {
            throw ValidationException::withMessages([
                'filename' => ["Tipe berkas '.{$extension}' tidak diizinkan."],
            ]);
        }

        $uploadId = strtolower((string) Str::uuid());
        $chunkSize = $this->resolveChunkSize();
        $totalChunks = (int) ceil($size / $chunkSize);
        $now = CarbonImmutable::now();
        $expiresAt = $now->addSeconds(self::TTL_SECONDS);

        $dir = $this->sessionDir($uploadId);
        $disk = Storage::disk('local');
        $disk->makeDirectory($dir);

        $meta = [
            'user_id' => $userId,
            'context' => $context,
            'filename' => $safeName,
            'size' => $size,
            'chunk_size' => $chunkSize,
            'total_chunks' => $totalChunks,
            'replace_media_file_id' => $replaceMediaFileId,
            'created_at' => $now->toIso8601String(),
            'expires_at' => $expiresAt->toIso8601String(),
        ];

        $metaPath = $disk->path($dir.'/meta.json');
        $metaTmp = $metaPath.'.tmp';
        $encoded = json_encode($meta, JSON_THROW_ON_ERROR);
        if (file_put_contents($metaTmp, $encoded) === false || ! rename($metaTmp, $metaPath)) {
            $disk->deleteDirectory($dir);
            throw new RuntimeException('Unable to write chunked upload metadata.');
        }

        return [
            'upload_id' => $uploadId,
            'chunk_size' => $chunkSize,
            'total_chunks' => $totalChunks,
            'max_file_size' => AllowedUploads::MAX_MEDIA_UPLOAD_BYTES,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }

    /**
     * Validate and atomically persist one chunk for an owned session.
     *
     * @return array{upload_id: string, chunk_index: int, received_bytes: int}
     */
    public function storeChunk(string $uploadId, int $userId, int $chunkIndex, UploadedFile $chunk): array
    {
        $meta = $this->loadOwnedSession($uploadId, $userId);
        $totalChunks = (int) $meta['total_chunks'];

        if ($chunkIndex < 0 || $chunkIndex >= $totalChunks) {
            throw ValidationException::withMessages([
                'chunk_index' => ['Indeks potongan unggahan di luar jangkauan.'],
            ]);
        }

        $expectedBytes = $this->expectedChunkSize($meta, $chunkIndex);
        $actualBytes = (int) $chunk->getSize();

        if ($actualBytes !== $expectedBytes) {
            throw ValidationException::withMessages([
                'chunk' => ["Ukuran potongan #{$chunkIndex} tidak sesuai ({$expectedBytes} byte diharapkan)."],
            ]);
        }

        $disk = Storage::disk('local');
        $partPath = $disk->path($this->sessionDir($uploadId).'/'.$this->partFilename($chunkIndex));
        $tmpPath = $partPath.'.tmp.'.bin2hex(random_bytes(4));

        $in = @fopen($chunk->getPathname(), 'rb');
        if ($in === false) {
            throw new RuntimeException('Unable to read uploaded chunk stream.');
        }

        $out = @fopen($tmpPath, 'wb');
        if ($out === false) {
            fclose($in);
            throw new RuntimeException('Unable to allocate temporary chunk file.');
        }

        try {
            $copied = stream_copy_to_stream($in, $out);
        } finally {
            fclose($in);
            fclose($out);
        }

        if ($copied !== $expectedBytes || ! rename($tmpPath, $partPath)) {
            @unlink($tmpPath);
            throw new RuntimeException('Unable to persist uploaded chunk.');
        }

        return [
            'upload_id' => $uploadId,
            'chunk_index' => $chunkIndex,
            'received_bytes' => $expectedBytes,
        ];
    }

    /**
     * Verify all parts and stream-concatenate them into an UploadedFile ready for validation.
     *
     * @return array{meta: array<string, mixed>, path: string, uploaded_file: UploadedFile}
     */
    public function assemble(string $uploadId, int $userId): array
    {
        $meta = $this->loadOwnedSession($uploadId, $userId);
        $disk = Storage::disk('local');
        $dir = $this->sessionDir($uploadId);
        $lockPath = $disk->path($dir.'/complete.lock');

        $lockHandle = @fopen($lockPath, 'c');
        if ($lockHandle === false) {
            throw new RuntimeException('Unable to acquire chunked upload assembly lock.');
        }

        flock($lockHandle, LOCK_EX);

        try {
            $totalChunks = (int) $meta['total_chunks'];
            $totalSize = (int) $meta['size'];
            $sumBytes = 0;

            for ($i = 0; $i < $totalChunks; $i++) {
                $partPath = $disk->path($dir.'/'.$this->partFilename($i));
                if (! is_file($partPath)) {
                    throw ValidationException::withMessages([
                        'chunks' => ["Potongan unggahan #{$i} belum diterima."],
                    ]);
                }

                clearstatcache(true, $partPath);
                $partSize = filesize($partPath);
                $expected = $this->expectedChunkSize($meta, $i);
                if ($partSize === false || $partSize !== $expected) {
                    throw ValidationException::withMessages([
                        'chunks' => ["Ukuran potongan #{$i} tidak utuh."],
                    ]);
                }

                $sumBytes += $partSize;
            }

            if ($sumBytes !== $totalSize) {
                throw ValidationException::withMessages([
                    'chunks' => ['Total ukuran potongan tidak cocok dengan ukuran berkas awal.'],
                ]);
            }

            $assembledPath = $disk->path($dir.'/assembled');
            $out = @fopen($assembledPath, 'wb');
            if ($out === false) {
                throw new RuntimeException('Unable to create assembled upload file.');
            }

            try {
                for ($i = 0; $i < $totalChunks; $i++) {
                    $partPath = $disk->path($dir.'/'.$this->partFilename($i));
                    $in = @fopen($partPath, 'rb');
                    if ($in === false) {
                        throw new RuntimeException("Unable to read chunk #{$i}.");
                    }

                    try {
                        stream_copy_to_stream($in, $out);
                    } finally {
                        fclose($in);
                    }
                }
            } finally {
                fclose($out);
            }

            clearstatcache(true, $assembledPath);
            if (filesize($assembledPath) !== $totalSize) {
                @unlink($assembledPath);
                throw new RuntimeException('Assembled file size verification failed.');
            }

            $uploadedFile = new UploadedFile(
                $assembledPath,
                (string) $meta['filename'],
                null,
                null,
                true,
            );

            return [
                'meta' => $meta,
                'path' => $assembledPath,
                'uploaded_file' => $uploadedFile,
            ];
        } finally {
            flock($lockHandle, LOCK_UN);
            fclose($lockHandle);
        }
    }

    public function abort(string $uploadId, int $userId): bool
    {
        if (! $this->isValidUuid($uploadId)) {
            return false;
        }

        $meta = $this->readMeta($uploadId);
        if ($meta === null || (int) ($meta['user_id'] ?? 0) !== $userId) {
            return false;
        }

        $this->cleanup($uploadId);

        return true;
    }

    public function cleanup(string $uploadId): void
    {
        if (! $this->isValidUuid($uploadId)) {
            return;
        }

        Storage::disk('local')->deleteDirectory($this->sessionDir($uploadId));
    }

    public function purgeExpired(): int
    {
        $disk = Storage::disk('local');
        if (! $disk->exists(self::ROOT_DIR)) {
            return 0;
        }

        $purged = 0;
        $now = CarbonImmutable::now();

        foreach ($disk->directories(self::ROOT_DIR) as $dir) {
            $uploadId = basename($dir);
            $meta = $this->isValidUuid($uploadId) ? $this->readMeta($uploadId) : null;

            if ($meta !== null) {
                if ($this->isExpired($meta, $now)) {
                    $disk->deleteDirectory($dir);
                    $purged++;
                }

                continue;
            }

            $absDir = $disk->path($dir);
            $mtime = @filemtime($absDir);
            if ($mtime === false || ($now->getTimestamp() - $mtime) >= self::TTL_SECONDS) {
                $disk->deleteDirectory($dir);
                $purged++;
            }
        }

        return $purged;
    }

    /**
     * @return array<string, mixed>
     */
    private function loadOwnedSession(string $uploadId, int $userId): array
    {
        if (! $this->isValidUuid($uploadId)) {
            throw new NotFoundHttpException('Upload session not found.');
        }

        $meta = $this->readMeta($uploadId);
        if ($meta === null || (int) ($meta['user_id'] ?? 0) !== $userId) {
            throw new NotFoundHttpException('Upload session not found.');
        }

        if ($this->isExpired($meta, CarbonImmutable::now())) {
            throw new HttpException(410, 'Sesi unggahan telah kedaluwarsa.');
        }

        return $meta;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function readMeta(string $uploadId): ?array
    {
        $disk = Storage::disk('local');
        $metaRel = $this->sessionDir($uploadId).'/meta.json';

        if (! $disk->exists($metaRel)) {
            return null;
        }

        try {
            $decoded = json_decode((string) $disk->get($metaRel), true, 16, JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            return null;
        }

        return is_array($decoded) ? $decoded : null;
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    private function expectedChunkSize(array $meta, int $chunkIndex): int
    {
        $totalChunks = (int) $meta['total_chunks'];
        $chunkSize = (int) $meta['chunk_size'];
        $totalSize = (int) $meta['size'];

        if ($chunkIndex < $totalChunks - 1) {
            return $chunkSize;
        }

        return $totalSize - ($totalChunks - 1) * $chunkSize;
    }

    private function countActiveSessionsForUser(int $userId): int
    {
        $disk = Storage::disk('local');
        if (! $disk->exists(self::ROOT_DIR)) {
            return 0;
        }

        $count = 0;
        $now = CarbonImmutable::now();

        foreach ($disk->directories(self::ROOT_DIR) as $dir) {
            $uploadId = basename($dir);
            if (! $this->isValidUuid($uploadId)) {
                continue;
            }

            $meta = $this->readMeta($uploadId);
            if ($meta !== null && (int) ($meta['user_id'] ?? 0) === $userId && ! $this->isExpired($meta, $now)) {
                $count++;
            }
        }

        return $count;
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    private function isExpired(array $meta, CarbonImmutable $now): bool
    {
        $expiresAt = $meta['expires_at'] ?? null;
        if (! is_string($expiresAt) || $expiresAt === '') {
            return true;
        }

        try {
            return CarbonImmutable::parse($expiresAt)->lessThanOrEqualTo($now);
        } catch (Throwable) {
            return true;
        }
    }

    private function parsePhpSizeToBytes(string $raw): ?int
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }

        if (is_numeric($trimmed)) {
            $intVal = (int) $trimmed;

            return $intVal > 0 ? $intVal : null;
        }

        $unit = strtolower(substr($trimmed, -1));
        $number = substr($trimmed, 0, -1);
        if (! is_numeric($number)) {
            return null;
        }

        $base = (int) $number;
        if ($base <= 0) {
            return null;
        }

        return match ($unit) {
            'g' => $base * 1024 * 1024 * 1024,
            'm' => $base * 1024 * 1024,
            'k' => $base * 1024,
            default => null,
        };
    }

    private function isValidUuid(string $uploadId): bool
    {
        return preg_match(self::UUID_PATTERN, $uploadId) === 1;
    }

    private function sessionDir(string $uploadId): string
    {
        return self::ROOT_DIR.'/'.strtolower($uploadId);
    }

    private function partFilename(int $chunkIndex): string
    {
        return 'part-'.str_pad((string) $chunkIndex, 6, '0', STR_PAD_LEFT);
    }
}
