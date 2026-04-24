<?php

namespace App\Http\Requests\Api\V1\Public;

use Illuminate\Foundation\Http\FormRequest;

class SearchRequest extends FormRequest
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
            'q' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function validated($key = null, $default = null): mixed
    {
        $value = parent::validated($key, $default);

        if ($key === 'q' || $key === null) {
            return trim((string) ($key ? $value : ($value['q'] ?? '')));
        }

        return $value;
    }
}
