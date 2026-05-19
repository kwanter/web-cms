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

        if (json_last_error() === JSON_ERROR_NONE) {
            if (is_array($decoded) && array_is_list($decoded)) {
                $keyValue = collect($decoded)
                    ->filter(fn ($item) => is_array($item) && array_key_exists('key', $item) && array_key_exists('value', $item))
                    ->mapWithKeys(fn ($item) => [$item['key'] => $item['value']])
                    ->all();

                if ($keyValue !== []) {
                    return $keyValue;
                }

                $normalized = collect($decoded)
                    ->filter(fn ($item) => is_array($item))
                    ->flatMap(fn ($item) => $item)
                    ->all();

                return $normalized === [] ? $decoded : $normalized;
            }

            return $decoded;
        }

        return $setting;
    }

    public static function publicMap(): Collection
    {
        return static::query()
            ->where('is_public', true)
            ->get()
            ->mapWithKeys(fn (Setting $setting) => [$setting->key => static::value($setting->key)]);
    }
}
