<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class BulkRenameRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer', 'exists:media_files,id'],
            'mode' => ['required', 'in:pattern,replace'],
            'pattern' => ['required_if:mode,pattern', 'string', 'max:255'],
            'find' => ['required_if:mode,replace', 'string', 'max:255'],
            'replace' => ['required_if:mode,replace', 'string', 'max:255'],
        ];
    }
}
