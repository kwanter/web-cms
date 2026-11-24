<?php

declare(strict_types=1);

namespace Tests\Unit\Ops;

use PHPUnit\Framework\TestCase;

final class StorageHtaccessTemplateTest extends TestCase
{
    private function repoRoot(): string
    {
        return dirname(__DIR__, 4);
    }

    public function test_template_hardens_without_denying_media(): void
    {
        $template = $this->repoRoot().'/ops/bootstrap/storage-htaccess.txt';
        $this->assertFileExists($template);
        $body = (string) file_get_contents($template);

        $this->assertMatchesRegularExpression('/Options -Indexes/', $body);
        $this->assertMatchesRegularExpression('/<FilesMatch/', $body);
        $this->assertMatchesRegularExpression('/Require all denied/', $body);

        // The public disk serves images and PDFs. A bare top-level deny would
        // 403 every media URL, so the deny must live inside FilesMatch only.
        $this->assertDoesNotMatchRegularExpression('/^Require all denied$/m', $body);
    }

    public function test_packaging_installs_the_template_for_both_layouts(): void
    {
        $script = (string) file_get_contents($this->repoRoot().'/ops/scripts/cpanel-package.sh');
        $this->assertStringContainsString('storage-htaccess.txt', $script);
        $this->assertStringContainsString('$BUILD_DIR/storage/.htaccess', $script);
        $this->assertStringContainsString('$BUILD_DIR/backend/public/storage/.htaccess', $script);
        $this->assertStringNotContainsString(
            'Create public_html/storage/.htaccess with: Require all denied (security)',
            $script,
        );
    }

    public function test_split_packager_installs_the_template(): void
    {
        $script = (string) file_get_contents($this->repoRoot().'/ops/scripts/cpanel-split-packages.py');
        $this->assertStringContainsString('ops/bootstrap/storage-htaccess.txt', $script);
        $this->assertStringContainsString('"public/storage/.htaccess"', $script);
    }
}
