<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for User (post/page author embed). Exposes only
 * display-safe fields so staff NIP login identifiers, roles, and login
 * timestamps never leak onto public endpoints.
 *
 * @mixin User
 */
class PublicUserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
        ];
    }
}
