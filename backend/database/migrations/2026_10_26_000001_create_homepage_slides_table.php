<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $signedMediaId = false;
        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            $mediaId = collect(Schema::getColumns('media_files'))->firstWhere('name', 'id');
            if ($mediaId === null || strtolower($mediaId['type_name']) !== 'bigint') {
                throw new RuntimeException('Expected media_files.id to be a BIGINT before creating homepage slides.');
            }
            // Older production dumps use a signed BIGINT; fresh schemas use
            // unsigned BIGINT. MySQL requires matching foreign-key signedness.
            $signedMediaId = ! str_contains(strtolower($mediaId['type']), 'unsigned');
        }

        Schema::create('homepage_slides', function (Blueprint $table) use ($signedMediaId) {
            $table->id();
            // Slides reference shared Media Library files; they never own or
            // copy the bytes. Hard-deleting the media detaches the slide.
            $table->bigInteger('media_file_id')->unsigned(! $signedMediaId)->nullable();
            $table->foreign('media_file_id')
                ->references('id')->on('media_files')
                ->nullOnDelete();
            $table->string('image_alt', 255);
            $table->string('title', 180);
            $table->string('description', 1000);
            $table->string('button_label', 80)->nullable();
            $table->string('button_url', 2048)->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('homepage_slides');
    }
};
