<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the tabs block survival through the post-content purifier pipeline
 * (spec spec-feature-editor-tabs-block §3 REQ-003, §5 AC-004): the
 * panels-only stored markup — `div.wp-tabs[data-tabs]` wrapping
 * `section.wp-tabs__panel[data-title]` with ordinary allowlisted content —
 * survives byte-structurally, while hostile markup is still stripped.
 */
class PurifierTabsBlockTest extends TestCase
{
    use RefreshDatabase;

    private const TABS_MARKUP =
        '<div class="wp-tabs" data-tabs>'
        .'<section class="wp-tabs__panel" data-title="Judul A"><p>Isi A</p><ul><li>poin</li></ul><a href="https://contoh.test/berita">tautan</a></section>'
        .'<section class="wp-tabs__panel" data-title="Judul B"><p>Isi B</p></section>'
        .'</div>';

    public function test_tabs_block_structure_survives_the_post_content_pipeline(): void
    {
        $cleaned = clean(self::TABS_MARKUP, 'post-content');

        $this->assertStringContainsString('<div class="wp-tabs" data-tabs', $cleaned);
        $this->assertSame(2, substr_count($cleaned, '<section class="wp-tabs__panel" data-title='));
        $this->assertStringContainsString('data-title="Judul A"', $cleaned);
        $this->assertStringContainsString('data-title="Judul B"', $cleaned);
        $this->assertStringContainsString('<p>Isi A</p>', $cleaned);
        $this->assertStringContainsString('<ul>', $cleaned);
        $this->assertStringContainsString('<li>poin</li>', $cleaned);
        $this->assertStringContainsString('href="https://contoh.test/berita"', $cleaned);
        $this->assertStringContainsString('<p>Isi B</p>', $cleaned);
    }

    public function test_hostile_markup_inside_tabs_is_stripped_but_panels_remain(): void
    {
        $hostile =
            '<div class="wp-tabs" data-tabs>'
            .'<section class="wp-tabs__panel" data-title="A"><script>alert(1)</script><p onclick="alert(2)">aman</p><span data-evil="x">teks</span></section>'
            .'<section class="wp-tabs__panel" data-title="B"><p>B</p></section>'
            .'</div>';

        $cleaned = clean($hostile, 'post-content');

        $this->assertStringNotContainsString('<script', $cleaned);
        $this->assertStringNotContainsString('onclick', $cleaned);
        $this->assertStringNotContainsString('data-evil', $cleaned);
        $this->assertSame(2, substr_count($cleaned, '<section class="wp-tabs__panel" data-title='));
        $this->assertStringContainsString('<p>aman</p>', $cleaned);
    }

    public function test_tabs_block_without_data_tabs_attribute_is_not_upgraded_markup(): void
    {
        // A bare div with sections but no data-tabs marker is still purified
        // content; the sections themselves must survive (they are allowlisted
        // elements), keeping the upgrade-script contract simple.
        $html = '<div class="wp-tabs"><section class="wp-tabs__panel" data-title="X"><p>X</p></section></div>';

        $cleaned = clean($html, 'post-content');

        $this->assertStringContainsString('wp-tabs__panel', $cleaned);
        $this->assertStringContainsString('data-title="X"', $cleaned);
    }

    public function test_fresh_editor_serialization_with_blank_panel_placeholders_survives(): void
    {
        // Cross-stack contract (plan-bugfix-tabs-block-not-rendering v1.1
        // REQ-101): the editor serializes a freshly inserted block with a
        // `<p><br /></p>` placeholder in every blank panel because
        // AutoFormat.RemoveEmpty erases truly empty elements. If a purifier
        // edit ever erases this shape, fresh tabs blocks vanish from the
        // database again (the v1.1 root cause).
        $fresh = '<div class="wp-tabs" data-tabs="">'
            .'<section class="wp-tabs__panel" data-title="Tab 1"><p><br /></p></section>'
            .'<section class="wp-tabs__panel" data-title="Tab 2"><p><br /></p></section>'
            .'</div>';

        $cleaned = clean($fresh, 'post-content');

        $this->assertStringContainsString('<div class="wp-tabs" data-tabs=""', $cleaned);
        $this->assertSame(2, substr_count($cleaned, '<section class="wp-tabs__panel" data-title='));
        $this->assertStringContainsString('data-title="Tab 1"', $cleaned);
        $this->assertStringContainsString('data-title="Tab 2"', $cleaned);
        $this->assertSame(2, substr_count($cleaned, '<p><br'));
    }
}
