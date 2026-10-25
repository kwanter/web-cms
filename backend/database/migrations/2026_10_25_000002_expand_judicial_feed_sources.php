<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $defaults = [
            'Berita Mahkamah Agung RI' => 'https://rss.pt-yogyakarta.go.id/?mari',
            'Berita Badilum' => 'https://badilum.mahkamahagung.go.id/berita/berita-kegiatan.html?format=feed&type=rss',
            'Pengumuman Mahkamah Agung RI' => 'https://rss.pt-yogyakarta.go.id/?maripengumuman',
            'Pengumuman Badilum' => 'https://rss.pt-yogyakarta.go.id/?badilumpengumuman',
            'Berita PT Samarinda' => 'https://pt-samarinda.go.id/wp-json/wp/v2/posts?categories=3&per_page=5&_fields=id,link,title,excerpt,date_gmt',
            'Pengumuman PT Samarinda' => 'https://pt-samarinda.go.id/wp-json/wp/v2/posts?categories=4&per_page=5&_fields=id,link,title,excerpt,date_gmt',
        ];
        $existing = Setting::value('rss_sources', []);
        $existing = is_array($existing) ? $existing : [];
        foreach (['Mahkamah Agung' => 'Pengumuman Mahkamah Agung RI', 'Badilum' => 'Pengumuman Badilum'] as $legacy => $label) {
            if (($existing[$legacy] ?? null) === $defaults[$label] && ! array_key_exists($label, $existing)) {
                $existing[$label] = $existing[$legacy];
                unset($existing[$legacy]);
            }
        }
        $ordered = [];

        foreach ($defaults as $label => $url) {
            $customLabel = array_search($url, $existing, true);
            $key = is_string($customLabel) ? $customLabel : $label;
            $ordered[$key] = $existing[$key] ?? $url;
            unset($existing[$key]);
        }

        Setting::query()->updateOrCreate(['key' => 'rss_sources'], [
            'group' => 'integrations',
            'value' => json_encode($ordered + $existing, JSON_THROW_ON_ERROR),
            'is_public' => true,
        ]);
    }

    public function down(): void
    {
        // Keep operator-edited sources when rolling back application code.
    }
};
