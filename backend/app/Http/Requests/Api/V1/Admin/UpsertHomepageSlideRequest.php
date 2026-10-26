<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Support\Media\StaticImageInspector;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Validator;
use League\Flysystem\FilesystemException;

class UpsertHomepageSlideRequest extends FormRequest
{
    private const FIELDS = [
        'media_file_id',
        'image_alt',
        'title',
        'description',
        'button_label',
        'button_url',
        'sort_order',
        'is_active',
    ];

    private bool $mediaFileIdWasSubmitted = false;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->mediaFileIdWasSubmitted = $this->exists('media_file_id');
        $normalized = [];

        foreach (['image_alt', 'title', 'description', 'button_label', 'button_url'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $normalized[$field] = trim($value);
            }
        }

        $buttonLabel = $normalized['button_label'] ?? $this->input('button_label');
        $buttonUrl = $normalized['button_url'] ?? $this->input('button_url');
        if ($this->exists(['button_label', 'button_url'])
            && ($buttonLabel === null || $buttonLabel === '')
            && ($buttonUrl === null || $buttonUrl === '')) {
            $normalized['button_label'] = null;
            $normalized['button_url'] = null;
        }

        $this->merge($normalized);
    }

    /** @return array<string, string|list<string>> */
    public function rules(): array
    {
        $updating = $this->homepageSlide() !== null;
        $required = $updating ? ['sometimes', 'required'] : ['required'];

        return [
            'media_file_id' => [$updating ? 'sometimes' : 'required', 'integer', 'min:1'],
            'image_alt' => [...$required, 'string', 'min:1', 'max:255'],
            'title' => [...$required, 'string', 'min:1', 'max:180'],
            'description' => [...$required, 'string', 'min:1', 'max:1000'],
            'button_label' => ['nullable', 'string', 'min:1', 'max:80'],
            'button_url' => ['nullable', 'string', 'max:2048'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0', 'max:2147483647'],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $this->validateFinalState($validator);
        });
    }

    /** @return array<string, mixed> */
    public function slideData(): array
    {
        $slide = $this->homepageSlide();
        $validated = $this->validated();

        return $slide === null
            ? $validated
            : array_replace($slide->only(self::FIELDS), $validated);
    }

    private function validateFinalState(Validator $validator): void
    {
        $slide = $this->homepageSlide();
        $data = $slide === null
            ? $validator->getData()
            : array_replace($slide->only(self::FIELDS), $validator->getData());

        $this->validateCta($validator, $data);

        if ($validator->errors()->has('media_file_id')) {
            return;
        }

        $isActive = in_array($data['is_active'] ?? false, [true, 1, '1'], true);
        $isActivating = $slide !== null && ! $slide->is_active && $isActive;
        $isSelectingMedia = $this->mediaFileIdWasSubmitted && ($data['media_file_id'] ?? null) !== null;
        if ($slide !== null && ! $isActivating && ! $isSelectingMedia) {
            return;
        }

        $mediaId = $data['media_file_id'] ?? null;
        if (! is_int($mediaId) && ! (is_string($mediaId) && ctype_digit($mediaId))) {
            $validator->errors()->add('media_file_id', 'Select a valid public JPEG, PNG, or WebP image.');

            return;
        }

        $mediaFile = MediaFile::query()->find((int) $mediaId);
        if ($mediaFile === null
            || $mediaFile->disk !== 'public'
            || ! in_array($mediaFile->mime_type, ['image/jpeg', 'image/png', 'image/webp'], true)
            || ! Storage::disk('public')->exists($mediaFile->path)) {
            $validator->errors()->add('media_file_id', 'Select a valid public JPEG, PNG, or WebP image.');

            return;
        }

        if (! in_array($mediaFile->mime_type, ['image/png', 'image/webp'], true)) {
            return;
        }

        try {
            $bytes = Storage::disk('public')->get($mediaFile->path);
        } catch (FilesystemException) {
            $validator->errors()->add('media_file_id', 'The selected image could not be inspected.');

            return;
        }

        if (! is_string($bytes)) {
            $validator->errors()->add('media_file_id', 'The selected image could not be inspected.');

            return;
        }

        if (app(StaticImageInspector::class)->inspect($mediaFile->mime_type, $bytes) !== StaticImageInspector::STATIC) {
            $validator->errors()->add('media_file_id', 'Select a confirmed static PNG or WebP image.');
        }
    }

    /** @param array<string, mixed> $data */
    private function validateCta(Validator $validator, array $data): void
    {
        if ($validator->errors()->has('button_label') || $validator->errors()->has('button_url')) {
            return;
        }

        $label = $data['button_label'] ?? null;
        $url = $data['button_url'] ?? null;
        if (($label === null) !== ($url === null)) {
            $validator->errors()->add('button_label', 'Provide both button label and URL, or clear both.');
            $validator->errors()->add('button_url', 'Provide both button label and URL, or clear both.');

            return;
        }

        if (is_string($url) && ! $this->isSafeDestination($url)) {
            $validator->errors()->add('button_url', 'The button URL must be a safe same-site path or an HTTP(S) URL.');
        }
    }

    private function isSafeDestination(string $url): bool
    {
        if ($url === '' || preg_match('/[\x00-\x1F\x7F\\\\]/', $url) || preg_match('/%(?![0-9A-Fa-f]{2})/', $url)) {
            return false;
        }

        if (str_starts_with($url, '/')) {
            return ! str_starts_with($url, '//');
        }

        $parts = parse_url($url);
        if (! is_array($parts)
            || ! isset($parts['scheme'], $parts['host'])
            || ! in_array(strtolower($parts['scheme']), ['http', 'https'], true)
            || isset($parts['user'])
            || isset($parts['pass'])) {
            return false;
        }

        return filter_var($url, FILTER_VALIDATE_URL) !== false;
    }

    private function homepageSlide(): ?HomepageSlide
    {
        $slide = $this->route('homepageSlide');

        return $slide instanceof HomepageSlide ? $slide : null;
    }
}
