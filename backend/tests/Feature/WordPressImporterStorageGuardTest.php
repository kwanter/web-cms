<?php

namespace Tests\Feature;

use App\Support\Imports\WordPressRestImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WordPressImporterStorageGuardTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    private function importer(): WordPressRestImporter
    {
        return new class extends WordPressRestImporter
        {
            public function extractImageMimeForTest(string $ct, ?string $body = null): ?string
            {
                return $this->extractImageMime($ct, $body);
            }

            public function isSafeStoredExtensionForTest(string $path): bool
            {
                return $this->isSafeStoredExtension($path);
            }
        };
    }

    public function test_spoofed_image_header_with_php_body_is_rejected(): void
    {
        $this->assertNull($this->importer()->extractImageMimeForTest(
            'image/jpeg',
            '<?php echo "pwned"; ?>'
        ));
    }

    public function test_image_header_with_real_png_body_is_accepted(): void
    {
        $this->assertSame('image/jpeg', $this->importer()->extractImageMimeForTest(
            'image/jpeg',
            base64_decode(self::PNG_1PX)
        ));
    }

    public function test_non_image_header_is_rejected_even_with_png_body(): void
    {
        $this->assertNull($this->importer()->extractImageMimeForTest(
            'text/html',
            base64_decode(self::PNG_1PX)
        ));
    }

    public function test_executable_extensions_are_blocklisted(): void
    {
        $imp = $this->importer();
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/shell.php'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.svg'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.html'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.phtml'));
        $this->assertTrue($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/photo.jpg'));
        $this->assertTrue($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/photo.webp'));
    }
}
