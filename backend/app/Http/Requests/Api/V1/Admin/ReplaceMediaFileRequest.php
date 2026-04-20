<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ReplaceMediaFileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'max:102400', 'mimes:jpg,jpeg,png,gif,webp,mp4,pdf,doc,docx'],
            'keep_metadata' => ['boolean'],
        ];
    }
}
