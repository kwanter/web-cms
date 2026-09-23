<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\MediaFile;
use App\Support\Media\PdfPublicationAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

final class PdfDeliveryController extends Controller
{
    public function __invoke(Request $request, PdfPublicationAccess $access, string $path): Response
    {
        $segment = '[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*';
        if (! preg_match('~^(?:attachments|media)/(?:'.$segment.'/)*'.$segment.'$~D', $path)
            || str_contains($request->getRequestUri(), '%')) {
            return $this->denied(400);
        }

        if ($request->query() !== [] || ! MediaFile::query()
            ->where('disk', 'local')
            ->where('mime_type', 'application/pdf')
            ->where('path', $path)
            ->exists() || ! $access->allows($path)) {
            return $this->denied(404);
        }

        $disk = Storage::disk('local');
        $root = realpath($disk->path(''));
        $file = realpath($disk->path($path));
        if ($root === false || $file === false || ! str_starts_with($file, $root.DIRECTORY_SEPARATOR) || ! is_file($file)) {
            return $this->denied(404);
        }

        $stream = fopen($file, 'rb');
        if ($stream === false) {
            return $this->denied(404);
        }

        $size = filesize($file);
        if ($size === false || $size < 5 || fread($stream, 5) !== '%PDF-') {
            fclose($stream);

            return $this->denied(404);
        }

        $start = 0;
        $end = $size - 1;
        $status = 200;
        $headers = [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
            'Cache-Control' => 'private, no-store',
            'Accept-Ranges' => 'bytes',
            'X-Content-Type-Options' => 'nosniff',
        ];

        $range = $request->header('Range');
        if ($range !== null) {
            if (! preg_match('/^bytes=(\d+)-(\d*)$/D', $range, $matches)
                || (int) $matches[1] >= $size
                || ($matches[2] !== '' && (int) $matches[2] < (int) $matches[1])) {
                fclose($stream);

                unset($headers['Content-Type'], $headers['Content-Disposition']);

                return response('', 416, $headers + ['Content-Range' => 'bytes */'.$size]);
            }

            $start = (int) $matches[1];
            $end = $matches[2] === '' ? $end : min((int) $matches[2], $end);
            $status = 206;
            $headers['Content-Range'] = "bytes {$start}-{$end}/{$size}";
        }

        $headers['Content-Length'] = (string) ($end - $start + 1);
        if ($request->isMethod('HEAD')) {
            fclose($stream);

            return response('', $status, $headers);
        }

        fseek($stream, $start);

        return response()->stream(static function () use ($stream, $start, $end): void {
            try {
                $remaining = $end - $start + 1;
                while ($remaining > 0 && ! feof($stream)) {
                    $bytes = fread($stream, min($remaining, 8192));
                    if ($bytes === false || $bytes === '') {
                        break;
                    }

                    echo $bytes;
                    $remaining -= strlen($bytes);
                }
            } finally {
                fclose($stream);
            }
        }, $status, $headers);
    }

    private function denied(int $status): Response
    {
        return response('', $status, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
