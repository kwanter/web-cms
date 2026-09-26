<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        // Route parameter can be 'page' (pages via apiResource) or 'post' (posts)
        $postId = $this->route('page')?->id ?? $this->route('post')?->id;

        return [
            'title' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', "unique:posts,slug,{$postId}"],
            'excerpt' => ['sometimes', 'nullable', 'string'],
            'content' => ['sometimes', 'nullable', 'string'],
            'type_category' => ['sometimes', 'nullable', 'string', 'max:100', Rule::in(['berita', 'pengumuman', 'artikel', 'kegiatan', 'relaas', 'lelang', 'maklumat', 'liputan', 'prestasi', 'ucapan'])],
            'status' => ['sometimes', 'string', 'in:draft,published,scheduled'],
            'featured_image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'featured_image_disk' => ['sometimes', 'nullable', 'string', 'max:50'],
            'video_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'sync_to_gallery' => ['boolean'],
            'is_featured' => ['boolean'],
            'pdf_viewer_enabled' => ['boolean'],
            'seo_title' => ['sometimes', 'nullable', 'string', 'max:255'],
            'seo_description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'published_at' => ['sometimes', 'nullable', 'date'],
            'categories' => ['sometimes', 'nullable', 'array'],
            'categories.*' => ['string', 'max:100'],
            'tags' => ['sometimes', 'nullable', 'array'],
            'tags.*' => ['string', 'max:100'],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('sync_to_gallery')) {
            $this->merge([
                'sync_to_gallery' => filter_var($this->input('sync_to_gallery'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE),
            ]);
        }

        if ($this->has('is_featured')) {
            $this->merge([
                'is_featured' => filter_var($this->input('is_featured'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE),
            ]);
        }

        if ($this->has('pdf_viewer_enabled')) {
            $this->merge([
                'pdf_viewer_enabled' => filter_var($this->input('pdf_viewer_enabled'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE),
            ]);
        }
    }
}
