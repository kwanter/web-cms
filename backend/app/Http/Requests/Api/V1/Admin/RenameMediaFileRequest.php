<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class RenameMediaFileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'filename' => ['required', 'string', 'max:255', 'not_regex:/[\/\\\\]/'],
        ];
    }
}
