<?php

namespace Database\Seeders;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\Menu;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\RssItem;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\Survey;
use App\Models\User;
use App\Models\VisitorStat;
use App\Models\YoutubeItem;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // AUD-14: initial credentials come from the environment, never hardcoded.
        // The seeder refuses to run without them (fail-closed), and accounts
        // are created only when absent (no credential re-assertion).
        $adminPassword = env('ADMIN_INITIAL_PASSWORD');
        $staffPassword = env('STAFF_INITIAL_PASSWORD');

        if ($adminPassword === null || $staffPassword === null) {
            throw new \RuntimeException('Seeder requires ADMIN_INITIAL_PASSWORD and STAFF_INITIAL_PASSWORD (set them in .env / phpunit.xml).');
        }

        $admin = User::query()->firstOrCreate(
            ['nip' => '199309172020121010'],
            [
                'name' => 'Admin IT',
                'role' => 'admin_it',
                'password' => $adminPassword,
                'is_active' => true,
            ]
        );

        $staff = User::query()->firstOrCreate(
            ['nip' => '199002152015021001'],
            [
                'name' => 'Staff Humas',
                'role' => 'staff_humas',
                'password' => $staffPassword,
                'is_active' => true,
            ]
        );

        $settings = [
            'site_title' => 'Pengadilan Negeri Tanah Grogot',
            'formal_title' => 'Mahkamah Agung Republik Indonesia',
            'tagline' => 'Transparan, akuntabel, dan responsif untuk layanan peradilan publik.',
            'hero_title' => 'Melayani Transparan, Akuntabel, dan Responsif',
            'phone' => 'Telp. (0543) 21012',
            'email' => 'pn.tanahgrogot@gmail.com',
            'address' => 'Jl. Jenderal Sudirman No. 19, Tanah Grogot, Paser, Kalimantan Timur',
            'service_hours' => '08.00 - 16.00 WITA',
            'office_hours_text' => 'Senin - Jumat, 08.00 - 16.00 WITA. Pelayanan PTSP tutup sementara saat istirahat siang.',
            'service_hours_mon_thu' => '08.30 - 16.00 WITA',
            'break_hours_mon_thu' => '12.00 - 13.00 WITA',
            'service_hours_fri' => '08.00 - 16.00 WITA',
            'break_hours_fri' => '12.00 - 13.30 WITA',
            'sidebar_notes' => 'Harap membawa identitas resmi saat datang ke kantor. Informasi mendesak dapat diajukan melalui kanal WhatsApp Humas.',
            'wa_number' => '6281154321012',
            'active_case_period' => '2026-03',
            'theme_tokens' => ['brand' => '#8f4b22', 'accent' => '#d9b26f'],
            'footer_links' => ['Profil Layanan' => '/halaman/profil-layanan', 'Hubungi Kami' => '/hubungi-kami'],
            'footer_layanan_links' => [
                'e-Court' => 'https://e-court.mahkamahagung.go.id',
                'SIPP' => 'https://sipp.mahkamahagung.go.id',
                'Komdanas' => 'https://komdanas.mahlehemahagung.go.id',
            ],
            'footer_aph_links' => [
                'Kejaksaan Negeri Paser' => 'https://kejari-paser.kejaksaan.go.id/',
                'Polres Paser' => 'https://tribratanews.poldakaltim.com/polres/paser/',
            ],
            'footer_contact_items' => [
                'PTSP' => '(0543) 21012 ext. 101',
                'Humas' => 'humas@pn-tanahgrogot.go.id',
            ],
            'footer_map_embed' => '<iframe src="https://www.google.com/maps?q=Tanah%20Grogot&output=embed" loading="lazy"></iframe>',
            'social_links' => ['instagram' => 'https://instagram.com/pntanahgrogot', 'youtube' => 'https://youtube.com/@pntanahgrogot'],
            'sidebar_links' => ['Jadwal Sidang' => '/jadwal-sidang', 'Survei' => '/survei'],
            'survey_form_url' => 'https://forms.gle/example-survey',
            'rss_sources' => [
                'Mahkamah Agung' => 'https://www.mahkamahagung.go.id/id/feed/berita',
                'Badilum' => 'https://badilum.mahkamahagung.go.id/feed',
            ],
            'youtube_feed_url' => 'https://www.youtube.com/feeds/videos.xml?channel_id=UCxfoRjLZ1v7pFv5bL5arP8Q',
            'sipp_schedule_url' => 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang',
            'integration_toggles' => ['rss' => true, 'youtube' => true, 'sipp' => true],
            'accessibility_defaults' => ['fontScale' => '1', 'contrast' => 'normal'],
            'accessibility_enabled' => true,
            'accessibility_default_font_scale' => '1',
            'accessibility_default_contrast' => 'normal',
            'accessibility_default_motion' => 'system',
            'accessibility_show_skip_links' => true,
            'accessibility_show_reading_guide' => true,
            'accessibility_show_focus_mode' => true,
            'accessibility_show_dyslexia_font' => true,
            'tts_enabled' => true,
            'tts_provider' => 'browser',
            'tts_default_voice' => '',
            'tts_default_rate' => '1',
            'tts_default_pitch' => '1',
            'tts_hover_enabled' => false,
            'tts_hover_delay_ms' => '700',
            'tts_selection_enabled' => true,
            'tts_max_chars' => '300',
            'tts_ignore_selectors' => ['.accessibility-widget', 'input', 'textarea', 'select', 'button', '[data-no-tts]'],
            'maklumat_publik_image' => '/assets/quick-maklumat.jpg',
            'maklumat_informasi_image' => '/assets/quick-informasi-perkara.jpg',
            'ketua_greeting_enabled' => 'true',
            'ketua_greeting_title' => 'Pengantar Ketua',
            'ketua_greeting_subtitle' => 'Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_excerpt' => 'Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Melalui kanal ini kami berkomitmen menghadirkan informasi layanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.',
            'ketua_greeting_name' => 'Ketua Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_role' => 'Ketua Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_image' => '',
            'ketua_greeting_href' => '/halaman/pengantar-ketua',
            'maintenance_enabled' => false,
            'maintenance_message' => null,
        ];

        foreach ($settings as $key => $value) {
            $group = match (true) {
                str_starts_with($key, 'accessibility_') => 'accessibility',
                str_starts_with($key, 'tts_') => 'text_to_speech',
                default => 'general',
            };

            Setting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'group' => $group,
                    'value' => is_array($value) || is_bool($value) ? json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : $value,
                    'is_public' => true,
                ]
            );
        }

        $posts = collect([
            [
                'title' => 'Pelayanan terpadu PN Tanah Grogot semakin ringkas melalui alur digital baru',
                'slug' => 'pelayanan-terpadu-pn-tanah-grogot-semakin-ringkas',
                'excerpt' => 'Portal publik dan dashboard CMS merangkum berita, pengumuman, statistik perkara, dan kontak bantuan.',
                'content' => '<p>Pengadilan Negeri Tanah Grogot menata ulang pengalaman publik melalui portal baru.</p>',
                'type_category' => 'berita',
                'status' => 'published',
                'author_id' => $staff->id,
                'is_featured' => true,
                'sync_to_gallery' => false,
                'published_at' => now()->subDay(),
            ],
            [
                'title' => 'Seleksi penyedia jasa tahun anggaran 2026',
                'slug' => 'seleksi-penyedia-jasa-tahun-anggaran-2026',
                'excerpt' => 'Pengumuman resmi terkait seleksi penyedia jasa.',
                'content' => '<p>Pemberitahuan pembaruan kanal pengadaan dan jadwal seleksi.</p>',
                'type_category' => 'pengumuman',
                'status' => 'published',
                'author_id' => $staff->id,
                'published_at' => now()->subDays(2),
            ],
            [
                'title' => 'Relaas panggilan sidang perkara 12/Pdt.G/2026/PN.Tgt',
                'slug' => 'relaas-panggilan-sidang-12-pdt-g-2026-pn-tgt',
                'excerpt' => 'Panggilan sidang untuk pihak berperkara.',
                'content' => '<p>Dokumen relaas telah diterbitkan dan dapat diunduh.</p>',
                'type_category' => 'relaas',
                'status' => 'published',
                'author_id' => $staff->id,
                'published_at' => now()->subDays(3),
            ],
            [
                'title' => 'Jadwal Sidang Terbatas minggu ini',
                'slug' => 'jadwal-sidang-terbatas',
                'excerpt' => 'Pengumuman pembatasan jadwal sidang selama seminggu.',
                'content' => '<p>Pengumuman pembatasan jadwal sidang untuk minggu ini.</p>',
                'type_category' => 'pengumuman',
                'status' => 'scheduled',
                'author_id' => $staff->id,
                'published_at' => now()->addDays(3),
            ],
        ])->map(fn (array $attributes) => Post::query()->updateOrCreate(
            ['slug' => $attributes['slug']],
            array_merge($attributes, ['post_type' => 'post'])
        ));

        $page = Post::query()->updateOrCreate(
            ['slug' => 'profil-layanan'],
            [
                'title' => 'Profil Layanan',
                'excerpt' => 'Ringkasan layanan publik Pengadilan Negeri Tanah Grogot.',
                'content' => '<p>Halaman profil layanan menampilkan visi layanan publik, kontak, dan agenda penting.</p>',
                'post_type' => 'page',
                'status' => 'published',
                'author_id' => $admin->id,
                'published_at' => now()->subDays(4),
            ]
        );

        $pengantarKetuaPage = Post::query()->updateOrCreate(
            ['slug' => 'pengantar-ketua'],
            [
                'title' => 'Pengantar Ketua Pengadilan Negeri Tanah Grogot',
                'excerpt' => 'Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot mengenai komitmen pelayanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.',
                'content' => '<p>Assalamu’alaikum warahmatullahi wabarakatuh.</p><p>Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Website ini kami hadirkan sebagai sarana informasi dan layanan publik yang terbuka, akuntabel, serta mudah diakses oleh masyarakat.</p><p>Pengadilan Negeri Tanah Grogot berkomitmen memberikan pelayanan peradilan yang profesional, transparan, berintegritas, dan berorientasi pada kebutuhan pencari keadilan.</p><p>Melalui kanal ini, masyarakat dapat memperoleh informasi mengenai layanan pengadilan, publikasi kegiatan, pengumuman, statistik perkara, dan berbagai informasi resmi lainnya.</p><p>Kami terus mendorong perbaikan layanan melalui pemanfaatan teknologi informasi serta membuka ruang masukan dari masyarakat demi terwujudnya pelayanan yang semakin baik.</p><p>Terima kasih atas kepercayaan dan dukungan seluruh pihak. Semoga website ini memberi manfaat bagi masyarakat dan mendukung keterbukaan informasi peradilan.</p><p>Wassalamu’alaikum warahmatullahi wabarakatuh.</p>',
                'post_type' => 'page',
                'type_category' => null,
                'status' => 'published',
                'author_id' => $admin->id,
                'published_at' => now()->subDays(4),
            ]
        );

        $galleryPost = Post::query()->updateOrCreate(
            ['slug' => 'dokumentasi-kegiatan-bulanan'],
            [
                'title' => 'Dokumentasi kegiatan bulanan',
                'excerpt' => 'Dokumentasi kegiatan internal dan layanan publik.',
                'content' => '<p>Galeri kegiatan semester I.</p>',
                'post_type' => 'post',
                'type_category' => 'prestasi',
                'status' => 'published',
                'author_id' => $staff->id,
                'published_at' => now()->subDays(5),
            ]
        );

        PostMedia::query()->updateOrCreate(
            ['post_id' => $galleryPost->id, 'file_path' => 'seed/gallery/ruang-layanan.jpg'],
            [
                'media_type' => 'image',
                'mime_type' => 'image/jpeg',
                'size' => 102400, // 100KB placeholder
                'sync_to_gallery' => true,
            ]
        );

        $galleryPost->update([
            'featured_image_path' => 'seed/gallery/ruang-layanan.jpg',
        ]);

        foreach ([
            ['name' => 'PTSP Online', 'slug' => 'ptsp-online', 'category' => 'layanan', 'location' => 'homepage', 'sort_order' => 1],
            ['name' => 'e-Court & e-Litigasi', 'slug' => 'e-court-e-litigasi', 'category' => 'mahkamah_agung', 'location' => 'homepage', 'sort_order' => 2],
            ['name' => 'Jadwal Sidang', 'slug' => 'jadwal-sidang', 'category' => 'pn', 'location' => 'sidebar', 'sort_order' => 3],
        ] as $application) {
            Application::query()->updateOrCreate(
                ['slug' => $application['slug']],
                [
                    'name' => $application['name'],
                    'description' => 'Aplikasi dan layanan digital resmi.',
                    'url_link' => 'https://example.com/'.Str::slug($application['slug']),
                    'category' => $application['category'],
                    'location' => $application['location'],
                    'sort_order' => $application['sort_order'],
                    'is_active' => true,
                ]
            );
        }

        foreach ([
            ['Beranda', '/', 'header', 'route', null, 1],
            ['Tentang Pengadilan', '/halaman/profil-layanan', 'header', 'page', $page->id, 2],
            ['Pengantar Ketua', '/halaman/pengantar-ketua', 'header', 'page', $pengantarKetuaPage->id, 3],
            ['Publikasi', '/berita', 'header', 'route', null, 4],
            ['Berita', '/berita', 'header', 'route', null, 1, 'Publikasi'],
            ['Pengumuman', '/pengumuman', 'header', 'route', null, 2, 'Publikasi'],
            ['Hubungi Kami', '/hubungi-kami', 'footer', 'route', null, 1],
        ] as $menuConfig) {
            [$label, $url, $location, $type, $linkedPostId, $sortOrder, $parentLabel] = array_pad($menuConfig, 7, null);

            $parentId = $parentLabel
                ? Menu::query()->where('label', $parentLabel)->where('menu_location', $location)->value('id')
                : null;

            Menu::query()->updateOrCreate(
                ['label' => $label, 'menu_location' => $location],
                [
                    'parent_id' => $parentId,
                    'url' => $url,
                    'target' => '_self',
                    'link_type' => $type,
                    'linked_post_id' => $linkedPostId,
                    'sort_order' => $sortOrder,
                    'is_active' => true,
                ]
            );
        }

        foreach ([
            ['2026-03', 'pidana', 'Pidana Biasa',     10, 3, 9, 7, 2, 4],
            ['2026-03', 'pidana', 'Pidana Singkat',   0, 0, 0, 0, 0, 0],
            ['2026-03', 'pidana', 'Pidana Cepat',     0, 0, 0, 0, 0, 0],
            ['2026-03', 'pidana', 'Perkara Lalu-Lintas', 5, 0, 5, 5, 0, 0],
            ['2026-03', 'pidana', 'Tindak Pidana Korupsi', 0, 0, 0, 0, 0, 0],
            ['2026-03', 'pidana', 'Pidana Anak',       2, 1, 2, 2, 0, 1],
            ['2026-03', 'pidana', 'Pidana Praperadilan', 1, 0, 1, 1, 0, 0],
            ['2026-03', 'pidana', 'Permohonan Restitusi', 0, 0, 0, 0, 0, 0],
            ['2026-03', 'pidana', 'Permohonan Kompensasi', 0, 0, 0, 0, 0, 0],
            ['2026-03', 'perdata', 'Gugatan',           12, 2, 5, 5, 0, 7],
            ['2026-03', 'perdata', 'Permohonan',         3, 0, 3, 3, 0, 0],
            ['2026-03', 'perdata', 'Gugatan Sederhana',  2, 0, 2, 2, 0, 0],
        ] as [$period, $caseType, $classification, $sisa_bulan_lalu, $perkara_masuk, $putus, $minutasi, $belum_minutasi, $sisa]) {
            CaseStatistic::query()->updateOrCreate(
                [
                    'period' => $period,
                    'case_type' => $caseType,
                    'classification' => $classification,
                ],
                [
                    'sisa_bulan_lalu' => $sisa_bulan_lalu,
                    'perkara_masuk' => $perkara_masuk,
                    'putus' => $putus,
                    'minutasi' => $minutasi,
                    'belum_minutasi' => $belum_minutasi,
                    'sisa' => $sisa,
                ]
            );
        }

        foreach ([
            ['skm', '2026-Q1', 89.50],
            ['ipk', '2026-Q1', 92.00],
            ['spkp', '2026-Q1', 90.25],
        ] as [$type, $period, $score]) {
            Survey::query()->updateOrCreate(
                ['survey_type' => $type, 'period' => $period],
                [
                    'score' => $score,
                    'summary' => 'Ringkasan hasil survei semester berjalan.',
                    'link_detail' => 'https://example.com/surveys/'.$type,
                ]
            );
        }

        VisitorStat::query()->updateOrCreate(
            ['date' => today(), 'type' => 'daily'],
            ['count' => 128]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => today()->startOfWeek(), 'type' => 'weekly'],
            ['count' => 640]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => today()->startOfMonth(), 'type' => 'monthly'],
            ['count' => 2140]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => null, 'type' => 'total'],
            ['count' => 18425]
        );

        foreach ([
            [
                'source_name' => 'Mahkamah Agung',
                'source_url' => 'https://www.mahkamahagung.go.id/id/feed/berita',
                'guid' => 'ma-1',
                'title' => 'Pembaruan kebijakan administrasi peradilan',
                'link_url' => 'https://www.mahkamahagung.go.id/id/berita/1',
                'summary' => 'Ringkasan kebijakan terbaru dari Mahkamah Agung.',
                'published_at' => now()->subHours(6),
            ],
            [
                'source_name' => 'Badilum',
                'source_url' => 'https://badilum.mahkamahagung.go.id/feed',
                'guid' => 'badilum-1',
                'title' => 'Monitoring integrasi SIPP daerah berjalan stabil',
                'link_url' => 'https://badilum.mahkamahagung.go.id/post/1',
                'summary' => 'Dirjen Badilum merilis pembaruan monitoring integrasi daerah.',
                'published_at' => now()->subDay(),
            ],
        ] as $item) {
            RssItem::query()->updateOrCreate(['guid' => $item['guid']], $item + ['is_active' => true]);
        }

        foreach ([
            [
                'video_id' => 'abc123video',
                'source_name' => 'PN Tanah Grogot',
                'source_url' => 'https://www.youtube.com/feeds/videos.xml?channel_id=UCxfoRjLZ1v7pFv5bL5arP8Q',
                'title' => 'Sosialisasi layanan PTSP terpadu',
                'watch_url' => 'https://www.youtube.com/watch?v=abc123video',
                'embed_url' => 'https://www.youtube.com/embed/abc123video',
                'thumbnail_url' => 'https://i.ytimg.com/vi/abc123video/hqdefault.jpg',
                'summary' => 'Video sosialisasi layanan PTSP dan informasi publik.',
                'published_at' => now()->subDays(2),
            ],
        ] as $item) {
            YoutubeItem::query()->updateOrCreate(['video_id' => $item['video_id']], $item + ['is_active' => true]);
        }

        foreach ([
            [
                'external_id' => sha1('2026-03-13|08:30|12/Pdt.G/2026/PN.Tgt'),
                'hearing_date' => '2026-03-13',
                'hearing_time' => '08:30',
                'case_number' => '12/Pdt.G/2026/PN.Tgt',
                'agenda' => 'Mediasi',
                'courtroom' => 'Ruang Sidang 1',
                'parties_summary' => 'PT Nusantara vs CV Paser Jaya',
                'source_url' => 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang',
                'raw_payload' => ['12/Pdt.G/2026/PN.Tgt', '2026-03-13', '08:30', 'Mediasi', 'Ruang Sidang 1'],
            ],
            [
                'external_id' => sha1('2026-03-14|10:00|54/Pid.B/2026/PN.Tgt'),
                'hearing_date' => '2026-03-14',
                'hearing_time' => '10:00',
                'case_number' => '54/Pid.B/2026/PN.Tgt',
                'agenda' => 'Pembuktian',
                'courtroom' => 'Ruang Sidang 2',
                'parties_summary' => 'Negara vs Budi Santoso',
                'source_url' => 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang',
                'raw_payload' => ['54/Pid.B/2026/PN.Tgt', '2026-03-14', '10:00', 'Pembuktian', 'Ruang Sidang 2'],
            ],
        ] as $item) {
            SippSchedule::query()->updateOrCreate(['external_id' => $item['external_id']], $item + ['is_active' => true]);
        }

        foreach ([
            ['rss', 'success', 2],
            ['youtube', 'success', 1],
            ['sipp', 'success', 2],
        ] as [$name, $status, $itemsSynced]) {
            IntegrationRun::query()->updateOrCreate(
                ['integration_name' => $name, 'source' => $name],
                [
                    'status' => $status,
                    'items_synced' => $itemsSynced,
                    'started_at' => now()->subHour(),
                    'finished_at' => now()->subMinutes(30),
                ]
            );
        }
    }
}
