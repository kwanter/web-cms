<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class PersonnelProfile extends Model
{
    protected $fillable = ['category', 'name', 'position', 'period', 'sort_order', 'is_active'];

    protected $hidden = ['photo_path', 'active_role_model'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    public function photoUrl(): string
    {
        return Storage::disk('public')->url($this->photo_path);
    }

    /** @return array<string, mixed> */
    public function publicProfile(): array
    {
        return [
            'id' => $this->id,
            'category' => $this->category,
            'name' => $this->name,
            'position' => $this->position,
            'period' => $this->period,
            'photo_url' => $this->photoUrl(),
            'href' => $this->category === 'role_model' ? '/halaman/profil-role-model' : '/halaman/profil-agen-perubahan',
        ];
    }
}
