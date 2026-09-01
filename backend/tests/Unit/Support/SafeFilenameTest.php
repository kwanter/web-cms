<?php

namespace Tests\Unit\Support;

use App\Support\SafeFilename;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

final class SafeFilenameTest extends TestCase
{
    public static function dangerousNamesProvider(): array
    {
        return [
            'path traversal with extension' => ['../../etc/shell.php'],
            'pure traversal' => ['../../..'],
            'empty' => [''],
            'null' => [null],
            'unicode' => ['résumé final.docx'],
            'overlong name' => [str_repeat('a', 105).'.pdf'],
            'hidden dotfile' => ['.env.backup'],
        ];
    }

    #[DataProvider('dangerousNamesProvider')]
    public function test_output_is_always_a_safe_basename(?string $input): void
    {
        $name = SafeFilename::normalize($input);

        $this->assertNotSame('', $name);
        $this->assertMatchesRegularExpression('/^[\w\-. ]+$/', $name);
        $this->assertStringNotContainsString('/', $name);
        $this->assertStringNotContainsString('\\', $name);
        $this->assertStringNotContainsString('..', $name);
        $this->assertLessThanOrEqual(100, strlen($name));
    }

    public function test_path_traversal_is_stripped_and_extension_shape_kept(): void
    {
        $name = SafeFilename::normalize('../../etc/shell.php');

        $this->assertSame('shell.php', $name);
        $this->assertSame('php', strtolower(pathinfo($name, PATHINFO_EXTENSION)));
    }

    public function test_empty_and_degenerate_names_fall_back_to_file(): void
    {
        $this->assertSame('file', SafeFilename::normalize(''));
        $this->assertSame('file', SafeFilename::normalize(null));
        $this->assertSame('file', SafeFilename::normalize('../../..'));
    }

    public function test_unicode_is_collapsed_to_word_chars(): void
    {
        $name = SafeFilename::normalize('résumé final.docx');

        $this->assertDoesNotMatchRegularExpression('/[^\x00-\x7F]/', $name, 'Non-ASCII must be replaced.');
        $this->assertSame('docx', pathinfo($name, PATHINFO_EXTENSION));
    }

    public function test_overlong_name_is_capped_with_extension_preserved(): void
    {
        $name = SafeFilename::normalize(str_repeat('a', 105).'.PDF');

        $this->assertSame('file.pdf', $name);
        $this->assertLessThanOrEqual(100, strlen($name));
    }

    public function test_ordinary_names_pass_through_unchanged(): void
    {
        $this->assertSame('laporan-2026 final.pdf', SafeFilename::normalize('laporan-2026 final.pdf'));
        $this->assertSame('laporan.pdf', SafeFilename::normalize('/var/tmp/laporan.pdf'));
    }
}
