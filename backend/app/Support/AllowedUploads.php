<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Single source for upload validation allowlists (extension + magic-byte).
 * Each kind preserves the exact allowlist previously duplicated across
 * controllers — no policy changes. SVG/HTML/PHP are excluded everywhere.
 */
final class AllowedUploads
{
    /** @var array<string, array{mimes: string, mimetypes: string}> */
    private const SETS = [
        'image' => [
            'mimes' => 'jpg,jpeg,png,gif,webp',
            'mimetypes' => 'image/jpeg,image/png,image/gif,image/webp',
        ],
        'personnel_profile' => [
            'mimes' => 'jpg,jpeg,png,webp',
            'mimetypes' => 'image/jpeg,image/png,image/webp',
        ],
        'attachment' => [
            'mimes' => 'pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,7z,txt,csv,jpg,jpeg,png,gif,webp,mp3,mp4,webm',
            'mimetypes' => 'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,application/x-rar-compressed,application/x-7z-compressed,text/plain,text/csv,image/jpeg,image/png,image/gif,image/webp,audio/mpeg,video/mp4,video/webm',
        ],
        'gallery' => [
            'mimes' => 'jpg,jpeg,png,gif,webp,mp4,webm',
            'mimetypes' => 'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm',
        ],
        'library' => [
            'mimes' => 'jpg,jpeg,png,gif,webp,mp4,mpeg,avi,mov,pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,7z,txt,csv,mp3,ogg,wav',
            'mimetypes' => 'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/mpeg,video/x-msvideo,video/quicktime,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,application/x-rar-compressed,application/x-7z-compressed,text/plain,text/csv,audio/mpeg,audio/ogg,audio/wav',
        ],
    ];

    /**
     * @return array{0: string, 1: string} mimes and mimetypes validation rules
     */
    public static function rules(string $kind, bool $allowMov = false): array
    {
        $set = self::SETS[$kind] ?? throw new \InvalidArgumentException("Unknown upload allowlist kind [{$kind}].");

        $mimes = $allowMov ? $set['mimes'].',mov' : $set['mimes'];
        $mimetypes = $allowMov ? $set['mimetypes'].',video/quicktime' : $set['mimetypes'];

        return ['mimes:'.$mimes, 'mimetypes:'.$mimetypes];
    }
}
