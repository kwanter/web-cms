<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Support\AllowedUploads;
use Illuminate\Foundation\Http\FormRequest;

class ReplaceMediaFileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB, ...AllowedUploads::replaceRules()],
            'keep_metadata' => ['boolean'],
        ];
    }
}
