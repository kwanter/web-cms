<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (app()->environment('testing')) {
            return;
        }

        $now = now();
        $adminId = DB::table('users')
            ->where('role', 'admin_it')
            ->orderBy('id')
            ->value('id') ?? DB::table('users')->orderBy('id')->value('id');

        $content = <<<'HTML'
<p>Assalamu’alaikum warahmatullahi wabarakatuh.</p>
<p>Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Website ini kami hadirkan sebagai sarana informasi dan layanan publik yang terbuka, akuntabel, serta mudah diakses oleh masyarakat.</p>
<p>Pengadilan Negeri Tanah Grogot berkomitmen memberikan pelayanan peradilan yang profesional, transparan, berintegritas, dan berorientasi pada kebutuhan pencari keadilan.</p>
<p>Melalui kanal ini, masyarakat dapat memperoleh informasi mengenai layanan pengadilan, publikasi kegiatan, pengumuman, statistik perkara, dan berbagai informasi resmi lainnya.</p>
<p>Kami terus mendorong perbaikan layanan melalui pemanfaatan teknologi informasi serta membuka ruang masukan dari masyarakat demi terwujudnya pelayanan yang semakin baik.</p>
<p>Terima kasih atas kepercayaan dan dukungan seluruh pihak. Semoga website ini memberi manfaat bagi masyarakat dan mendukung keterbukaan informasi peradilan.</p>
<p>Wassalamu’alaikum warahmatullahi wabarakatuh.</p>
HTML;

        $existing = DB::table('posts')
            ->where('slug', 'pengantar-ketua')
            ->where('post_type', 'page')
            ->first();

        $data = [
            'title' => 'Pengantar Ketua Pengadilan Negeri Tanah Grogot',
            'excerpt' => 'Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot mengenai komitmen pelayanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.',
            'content' => $content,
            'post_type' => 'page',
            'type_category' => null,
            'status' => 'published',
            'author_id' => $adminId,
            'published_at' => $existing?->published_at ?? $now,
            'updated_at' => $now,
        ];

        if ($existing) {
            DB::table('posts')->where('id', $existing->id)->update($data);
        } else {
            DB::table('posts')->insert(array_merge($data, [
                'slug' => 'pengantar-ketua',
                'created_at' => $now,
            ]));
        }
    }

    public function down(): void
    {
        DB::table('posts')
            ->where('slug', 'pengantar-ketua')
            ->where('post_type', 'page')
            ->delete();
    }
};
