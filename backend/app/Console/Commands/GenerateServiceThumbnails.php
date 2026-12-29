<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Application;
use App\Support\Media\StaticImageInspector;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Throwable;

final class GenerateServiceThumbnails extends Command
{
    protected $signature = 'media:service-thumbnails';

    protected $description = 'Prepare WebP backgrounds for the active homepage service tiles.';

    private const WIDTH = 768;

    public function handle(StaticImageInspector $inspector): int
    {
        if (! function_exists('imagewebp')) {
            $this->warn('GD WebP support is unavailable. Service tiles will keep their original images.');

            return self::SUCCESS;
        }

        $disk = Storage::disk('public');
        $generated = 0;
        foreach (Application::homepageQuickLinks() as $service) {
            $thumbnail = $service->serviceThumbnailPath();
            if ($thumbnail === null || $disk->exists($thumbnail)) {
                continue;
            }

            try {
                $source = $service->banner_path;
                if (! $disk->exists($source) || $disk->size($source) > 10 * 1024 * 1024) {
                    continue;
                }

                $webp = $this->resize($disk->get($source) ?? '', $inspector);
                if ($webp === null) {
                    continue;
                }

                // Local public disk: publish atomically so readers never see a partial image.
                File::replace($disk->path($thumbnail), $webp, 0644);
                // An editor may have replaced the banner while GD was decoding it.
                clearstatcache(true, $disk->path($source));
                if (! is_file($disk->path($source))) {
                    $disk->delete($thumbnail);

                    continue;
                }
                $generated++;
            } catch (Throwable $error) {
                report($error);
                $this->warn("Skipped service {$service->id}: could not prepare the thumbnail.");
            }
        }
        $this->info("Generated {$generated} service thumbnail(s).");

        return self::SUCCESS;
    }

    private function resize(string $bytes, StaticImageInspector $inspector): ?string
    {
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        if (! $mime || $inspector->inspect($mime, $bytes) !== StaticImageInspector::STATIC) {
            return null;
        }

        $size = getimagesizefromstring($bytes);
        // Bound decoded memory on shared hosting, independently of compressed file size.
        if (! $size || $size[0] <= self::WIDTH || $size[0] * $size[1] > 16_000_000) {
            return null;
        }

        $source = imagecreatefromstring($bytes);
        if (! $source) {
            return null;
        }
        $height = max(1, (int) round($size[1] * self::WIDTH / $size[0]));
        $tile = imagecreatetruecolor(self::WIDTH, $height);
        imagealphablending($tile, false);
        imagesavealpha($tile, true);
        imagecopyresampled($tile, $source, 0, 0, 0, 0, self::WIDTH, $height, $size[0], $size[1]);

        ob_start();
        try {
            $webp = imagewebp($tile, null, 82) ? ob_get_contents() : false;
        } finally {
            ob_end_clean();
        }

        return $webp && strlen($webp) < strlen($bytes) ? $webp : null;
    }
}
