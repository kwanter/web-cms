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
        Schema::create('menus', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('menus')->nullOnDelete();
            $table->string('label');
            $table->string('url');
            $table->enum('target', ['_self', '_blank'])->default('_self');
            $table->enum('menu_location', ['header', 'footer'])->default('header');
            $table->enum('link_type', ['post', 'page', 'route', 'external'])->default('route');
            $table->string('route_name')->nullable();
            $table->foreignId('linked_post_id')->nullable()->constrained('posts')->nullOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('menus');
    }
};
