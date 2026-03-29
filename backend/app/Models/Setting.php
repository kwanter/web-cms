<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

class Setting extends Model
{
    use HasFactory;

    protected $fillable = [
        'group',
        'key',
        'value',
        'is_public',
    ];

    protected function casts(): array
    {
        return [
            'is_public' => 'boolean',
        ];
    }

    public static function value(string $key, mixed $default = null): mixed
    {
        $setting = static::query()->where('key', $key)->value('value');

        if ($setting === null) {
            return $default;
        }

        $decoded = json_decode($setting, true);

        return json_last_error() === JSON_ERROR_NONE ? $decoded : $setting;
    }

    public static function publicMap(): Collection
    {
        return static::query()
            ->where('is_public', true)
            ->get()
            ->mapWithKeys(fn (Setting $setting) => [$setting->key => static::value($setting->key)]);
    }
}
