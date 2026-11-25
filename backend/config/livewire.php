<?php

// Overrides only Livewire's temporary upload block. The package merges this
// file shallowly (top-level keys), so every key of the block is restated here
// with the package default except `disk`.
return [
    'temporary_file_upload' => [
        // Keep in-flight uploads on the private disk. The default disk is
        // `public` in production, which would place livewire-tmp/ inside the
        // web-served media root (CVE-ASSESS-01).
        'disk' => 'local',
        'rules' => null,
        'directory' => null,
        'middleware' => null,
        'preview_mimes' => [
            'png', 'gif', 'bmp', 'svg', 'wav', 'mp4',
            'mov', 'avi', 'wmv', 'mp3', 'm4a',
            'jpg', 'jpeg', 'mpga', 'webp', 'wma',
        ],
        'max_upload_time' => 5,
        'cleanup' => true,
    ],
];
