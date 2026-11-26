<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Support\ExternalLink;
use Dedoc\Scramble\Attributes\BodyParameter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SettingController extends Controller
{
    /** @var array<string, array<int, string>> */
    private const ENUMS = [
        'accessibility_default_contrast' => ['normal', 'high', 'dark', 'yellow_black'],
        'accessibility_default_motion' => ['system', 'reduce'],
        'tts_provider' => ['browser', 'ninerouter'],
    ];

    /** @var array<string, array{0: float|int, 1: float|int}> */
    private const RANGES = [
        'accessibility_default_font_scale' => [0.875, 1.5],
        'tts_default_rate' => [0.5, 1.5],
        'tts_default_pitch' => [0.5, 1.5],
        'tts_hover_delay_ms' => [300, 3000],
        'tts_max_chars' => [40, 1000],
    ];

    private const BOOL_KEYS = [
        'accessibility_enabled',
        'accessibility_show_skip_links',
        'accessibility_show_reading_guide',
        'accessibility_show_focus_mode',
        'accessibility_show_dyslexia_font',
        'tts_enabled',
        'tts_hover_enabled',
        'tts_selection_enabled',
    ];

    public function index(): JsonResponse
    {
        $settings = Setting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get(['id', 'group', 'key', 'value', 'is_public'])
            ->groupBy('group')
            ->map(
                fn ($group) => $group->map(
                    fn (Setting $setting) => [
                        'id' => $setting->id,
                        'key' => $setting->key,
                        'value' => $setting->value,
                        'is_public' => $setting->is_public,
                    ]
                )->values()
            );

        return response()->json($settings);
    }

    /**
     * Update existing settings atomically.
     *
     * Homepage playback keys are public settings in group homepage_slider.
     * homepage_slider_autoplay defaults to false and accepts JSON booleans or
     * canonical strings "true"/"false" only. homepage_slider_interval_ms defaults
     * to 6000 and accepts JSON integers or decimal integer strings in the
     * inclusive range 5000 through 30000. Fractions, invalid booleans, missing
     * values, and out-of-range values return 422 and reject the entire batch
     * without saving any setting. Other keys retain their existing normalization.
     *
     * @throws ValidationException
     */
    #[BodyParameter('settings.*.value', type: 'mixed', infer: false)]
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.*.key' => ['required', 'string', 'max:255'],
            'settings.*.value' => ['nullable'],
        ]);

        $items = collect($validated['settings'])->map(function (array $item): array {
            $item['value'] = $this->normalizeValue($item['key'], $item['value'] ?? null);

            return $item;
        });

        $keys = $items->pluck('key');
        $existing = Setting::query()->whereIn('key', $keys)->get()->keyBy('key');

        // Reject keys that do not exist as settings — writing them through
        // untyped means arbitrary rows could be created or typos silently
        // dropped. Keys must be created via seeding or Filament SiteSettings.
        $unknown = $keys->reject(fn (mixed $key): bool => $existing->has($key))->values();
        if ($unknown->isNotEmpty()) {
            throw ValidationException::withMessages([
                'settings' => 'Unknown setting keys: '.$unknown->implode(', '),
            ]);
        }

        DB::transaction(function () use ($items, $existing): void {
            foreach ($items as $item) {
                $setting = $existing->get($item['key']);
                $setting->value = $item['value'];
                $setting->save();
            }
        });

        return response()->json(['message' => 'Settings updated successfully.']);
    }

    private function normalizeValue(string $key, mixed $value): mixed
    {
        if ($key === 'homepage_slider_autoplay') {
            if (! in_array($value, [true, false, 'true', 'false'], true)) {
                throw ValidationException::withMessages([$key => 'Setting must be true or false.']);
            }

            return is_bool($value) ? json_encode($value) : $value;
        }

        if ($key === 'homepage_slider_interval_ms') {
            if ((! is_int($value) && (! is_string($value) || ! preg_match('/^[0-9]+$/D', $value)))
                || (int) $value < 5000 || (int) $value > 30000) {
                throw ValidationException::withMessages([$key => 'Setting must be an integer between 5000 and 30000.']);
            }

            return (string) (int) $value;
        }

        if (isset(self::ENUMS[$key])) {
            if (! is_string($value) || ! in_array($value, self::ENUMS[$key], true)) {
                throw ValidationException::withMessages([$key => 'Invalid setting value.']);
            }

            return $value;
        }

        if (in_array($key, self::BOOL_KEYS, true)) {
            return json_encode(filter_var($value, FILTER_VALIDATE_BOOLEAN));
        }

        if (isset(self::RANGES[$key])) {
            if (! is_numeric($value)) {
                throw ValidationException::withMessages([$key => 'Setting must be numeric.']);
            }

            [$min, $max] = self::RANGES[$key];
            $number = max($min, min($max, (float) $value));

            return (string) (str_ends_with($key, '_ms') || $key === 'tts_max_chars' ? (int) round($number) : $number);
        }

        if ($key === 'tts_ignore_selectors') {
            $decoded = is_string($value) ? json_decode($value, true) : $value;
            if (! is_array($decoded)) {
                throw ValidationException::withMessages([$key => 'Setting must be an array.']);
            }

            $selectors = array_values(array_filter($decoded, fn ($item) => is_string($item) && strlen($item) <= 80));

            return json_encode(array_slice($selectors, 0, 20), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        }

        ExternalLink::validateLinkSettingValue($key, $value);

        return $value;
    }
}
