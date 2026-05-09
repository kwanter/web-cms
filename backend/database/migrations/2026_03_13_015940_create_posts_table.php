<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->string('excerpt', 500)->nullable();
            $table->longText('content')->nullable();
            $table->enum('post_type', ['post', 'page'])->default('post');
            $table->enum('type_category', ['berita', 'pengumuman', 'artikel', 'liputan', 'kegiatan', 'prestasi', 'ucapan', 'relaas', 'maklumat', 'lelang'])->nullable();
            $table->enum('status', ['draft', 'scheduled', 'published'])->default('draft');
            $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('featured_image_path')->nullable();
            $table->string('featured_image_disk')->default('public');
            $table->string('video_url')->nullable();
            $table->boolean('sync_to_gallery')->default(false);
            $table->boolean('is_featured')->default(false);
            $table->string('seo_title')->nullable();
            $table->string('seo_description', 500)->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['post_type', 'status']);
            $table->index(['type_category', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('posts');
    }
};
