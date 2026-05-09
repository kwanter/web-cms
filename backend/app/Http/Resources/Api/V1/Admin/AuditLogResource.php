<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin AuditLog */
class AuditLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'user_name' => $this->whenLoaded('user', fn () => $this->user?->name),
            'user' => $this->whenLoaded('user', fn () => new UserResource($this->user)),
            'action_type' => $this->action_type,
            'module' => $this->module,
            'record_type' => $this->record_type,
            'record_id' => $this->record_id,
            'ip_address' => $this->ip_address,
            'user_agent' => $this->user_agent,
            'changes_json' => $this->changes_json,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
