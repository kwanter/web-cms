<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Post;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Default site data previously embedded in migrations (A2): settings (via
 * DefaultSettingsSeeder) plus the pengantar-ketua page. Idempotent, so it is
 * safe on prod (data already migrated) and on fresh installs via `composer
 * setup`. Tests seed DefaultSettingsSeeder only — the page is created where
 * DatabaseSeeder runs (PublicApiTest).
 */
class DefaultDataSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call(DefaultSettingsSeeder::class);
        $this->seedPengantarKetuaPage();
    }

    private function seedPengantarKetuaPage(): void
    {
        $authorId = DB::table('users')
            ->where('role', 'admin_it')
            ->orderBy('id')
            ->value('id')
            ?? DB::table('users')->orderBy('id')->value('id');

        $content = <<<'HTML'
<p>Assalamu'alaikum warahmatullahi wabarakatuh.</p>
<p>Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Website ini kami hadirkan sebagai sarana informasi dan layanan publik yang terbuka, akuntabel, serta mudah diakses oleh masyarakat.</p>
<p>Pengadilan Negeri Tanah Grogot berkomitmen memberikan pelayanan peradilan yang profesional, transparan, berintegritas, dan berorientasi pada kebutuhan pencari keadilan.</p>
<p>Melalui kanal ini, masyarakat dapat memperoleh informasi mengenai layanan pengadilan, publikasi kegiatan, pengumuman, statistik perkara, dan berbagai informasi resmi lainnya.</p>
<p>Kami terus mendorong perbaikan layanan melalui pemanfaatan teknologi informasi serta membuka ruang masukan dari masyarakat demi terwujudnya pelayanan yang semakin baik.</p>
<p>Terima kasih atas kepercayaan dan dukungan seluruh pihak. Semoga website ini memberi manfaat bagi masyarakat dan mendukung keterbukaan informasi peradilan.</p>
<p>Wassalamu'alaikum warahmatullahi wabarakatuh.</p>
HTML;

        Post::query()->updateOrCreate(
            ['slug' => 'pengantar-ketua', 'post_type' => 'page'],
            [
                'title' => 'Pengantar Ketua Pengadilan Negeri Tanah Grogot',
                'excerpt' => 'Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot mengenai komitmen pelayanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.',
                'content' => $content,
                'type_category' => null,
                'status' => 'published',
                'author_id' => $authorId,
                'published_at' => now(),
            ],
        );
    }
}
