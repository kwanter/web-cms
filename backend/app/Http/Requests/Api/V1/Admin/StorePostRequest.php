<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePostRequest extends FormRequest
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
        return [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'unique:posts,slug'],
            'excerpt' => ['nullable', 'string'],
            'content' => ['nullable', 'string'],
            'post_type' => ['sometimes', 'string', 'in:post,page'],
            'type_category' => ['nullable', 'string', 'max:100', Rule::in(['berita', 'pengumuman', 'artikel', 'kegiatan', 'relaas', 'lelang', 'maklumat', 'liputan', 'prestasi', 'ucapan'])],
            'status' => ['required', 'string', 'in:draft,published,scheduled'],
            'author_id' => ['nullable', 'integer', 'exists:users,id'],
            'featured_image_path' => ['nullable', 'string', 'max:500'],
            'featured_image_disk' => ['nullable', 'string', 'max:50'],
            'video_url' => ['nullable', 'string', 'max:500'],
            'sync_to_gallery' => ['boolean'],
            'is_featured' => ['boolean'],
            'pdf_viewer_enabled' => ['boolean'],
            'seo_title' => ['nullable', 'string', 'max:255'],
            'seo_description' => ['nullable', 'string', 'max:500'],
            'published_at' => ['nullable', 'date'],
            'categories' => ['nullable', 'array'],
            'categories.*' => ['string', 'max:100'],
            'tags' => ['nullable', 'array'],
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
