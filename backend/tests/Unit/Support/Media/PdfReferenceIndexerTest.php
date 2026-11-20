<?php

declare(strict_types=1);

namespace Tests\Unit\Support\Media;

use App\Support\Media\PdfReferenceIndexer;
use Tests\TestCase;

final class PdfReferenceIndexerTest extends TestCase
{
    public function test_extracts_only_storage_anchors(): void
    {
        $html = <<<'HTML'
        <p><a href="/storage/attachments/a.pdf">A</a></p>
        <p><a href="https://api.pn-tanahgrogot.go.id/storage/media/b.pdf">B</a></p>
        <p><a href="/storage/attachments/a.pdf">duplicate</a></p>
        <p><a href="/storage/attachments/c.pdf?download=1">query</a></p>
        <p><a href="https://evil.test/storage/attachments/d.pdf">hostile</a></p>
        <p><img src="/storage/media/e.png"></p>
        HTML;

        config(['filesystems.disks.public.url' => 'https://api.pn-tanahgrogot.go.id/storage']);

        $this->assertSame(
            ['attachments/a.pdf', 'media/b.pdf'],
            PdfReferenceIndexer::pathsFor($html),
        );
    }

    public function test_rejects_traversal_and_empty_paths(): void
    {
        $html = '<a href="/storage/../.env">x</a><a href="/storage/">y</a>';

        $this->assertSame([], PdfReferenceIndexer::pathsFor($html));
    }
}
