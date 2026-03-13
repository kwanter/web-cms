<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rss_items', function (Blueprint $table): void {
            $table->id();
            $table->string('source_name');
            $table->string('source_url');
            $table->string('guid')->unique();
            $table->string('title');
            $table->string('link_url');
            $table->text('summary')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rss_items');
    }
};
