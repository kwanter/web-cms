<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class HomepageSliderSettingsTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private const AUTOPLAY = 'homepage_slider_autoplay';

    private const INTERVAL = 'homepage_slider_interval_ms';

    private const ENDPOINT = '/api/v1/admin/settings';

    public function test_migration_registers_public_defaults(): void
    {
        foreach ([self::AUTOPLAY => 'false', self::INTERVAL => '6000'] as $key => $value) {
            $this->assertDatabaseHas('settings', [
                'key' => $key, 'value' => $value, 'group' => 'homepage_slider', 'is_public' => true,
            ]);
        }
    }

    public function test_specific_migration_preserves_operator_values_on_up(): void
    {
        $this->withDisposableSettings(function ($migration): void {
            DB::table('settings')->insert([
                ['key' => self::AUTOPLAY, 'value' => 'true', 'group' => 'homepage_slider', 'is_public' => true],
                ['key' => self::INTERVAL, 'value' => '9000', 'group' => 'homepage_slider', 'is_public' => true],
                ['key' => 'sentinel', 'value' => 'preserve', 'group' => 'general', 'is_public' => false],
            ]);
            $migration->up();
            $migration->up();
            $this->assertSame('true', DB::table('settings')->where('key', self::AUTOPLAY)->value('value'));
            $this->assertSame('9000', DB::table('settings')->where('key', self::INTERVAL)->value('value'));
            $this->assertSame('preserve', DB::table('settings')->where('key', 'sentinel')->value('value'));
            $this->assertSame(3, DB::table('settings')->count());
        });
    }

    public function test_specific_migration_down_and_up_only_affect_feature_keys(): void
    {
        $this->withDisposableSettings(function ($migration): void {
            DB::table('settings')->insert(['key' => 'sentinel', 'value' => 'preserve', 'group' => 'general', 'is_public' => false]);
            $migration->up();
            $this->assertSame(3, DB::table('settings')->count());
            $migration->down();
            $this->assertSame(['sentinel'], DB::table('settings')->pluck('key')->all());
            $this->assertSame('preserve', DB::table('settings')->value('value'));
            $migration->up();
            $this->assertSame('false', DB::table('settings')->where('key', self::AUTOPLAY)->value('value'));
            $this->assertSame('6000', DB::table('settings')->where('key', self::INTERVAL)->value('value'));
            $this->assertSame('preserve', DB::table('settings')->where('key', 'sentinel')->value('value'));
        });
    }

    #[DataProvider('validPlaybackValues')]
    public function test_canonical_transport_round_trips_to_typed_public_values(mixed $autoplay, mixed $interval, bool $expected, int $milliseconds): void
    {
        $this->prepareSettings();
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->putJson(self::ENDPOINT, ['settings' => [
                ['key' => self::AUTOPLAY, 'value' => $autoplay],
                ['key' => self::INTERVAL, 'value' => $interval],
            ]])->assertOk();
        $this->assertSame($expected ? 'true' : 'false', Setting::query()->where('key', self::AUTOPLAY)->value('value'));
        $this->assertSame((string) $milliseconds, Setting::query()->where('key', self::INTERVAL)->value('value'));
        $this->assertSame($expected, Setting::publicMap()->get(self::AUTOPLAY));
        $this->assertSame($milliseconds, Setting::publicMap()->get(self::INTERVAL));
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()
            ->assertJsonPath('homepage_slider.autoplay', $expected)
            ->assertJsonPath('homepage_slider.interval_ms', $milliseconds);
    }

    public static function validPlaybackValues(): array
    {
        return [
            'json lower boundary' => [true, 5000, true, 5000],
            'json upper boundary' => [false, 30000, false, 30000],
            'string false' => ['false', '6000', false, 6000],
            'string true' => ['true', '30000', true, 30000],
        ];
    }

    #[DataProvider('invalidPlaybackValues')]
    public function test_invalid_values_reject_the_entire_batch(string $key, mixed $value): void
    {
        $this->prepareSettings();
        Setting::query()->updateOrCreate(['key' => 'slider_test_sentinel'], ['group' => 'general', 'value' => 'unchanged']);
        $before = Setting::query()->whereIn('key', [self::AUTOPLAY, self::INTERVAL, 'slider_test_sentinel'])->pluck('value', 'key')->all();
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->json('PUT', self::ENDPOINT, ['settings' => [
                ['key' => 'slider_test_sentinel', 'value' => 'must not save'],
                ['key' => $key === self::AUTOPLAY ? self::INTERVAL : self::AUTOPLAY, 'value' => $key === self::AUTOPLAY ? 9000 : true],
                ['key' => $key, 'value' => $value],
            ]], [], JSON_PRESERVE_ZERO_FRACTION)->assertUnprocessable()->assertJsonValidationErrors($key);
        $this->assertSame($before, Setting::query()->whereIn('key', array_keys($before))->pluck('value', 'key')->all());
    }

    public static function invalidPlaybackValues(): array
    {
        $cases = [];
        foreach (['yes', 'TRUE', '1', '0', '', 1, 0, null, [], 1.0] as $index => $value) {
            $cases['boolean '.$index] = [self::AUTOPLAY, $value];
        }
        foreach ([4999, 30001, 5000.5, 5000.0, '5000.5', '5000.0', '6e3', 'no', null, [], true, '9999999999999999999999999999'] as $index => $value) {
            $cases['interval '.$index] = [self::INTERVAL, $value];
        }

        return $cases;
    }

    public function test_missing_feature_value_is_rejected_without_writing_other_keys(): void
    {
        $this->prepareSettings();
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->putJson(self::ENDPOINT, ['settings' => [
                ['key' => self::AUTOPLAY, 'value' => true], ['key' => self::INTERVAL],
            ]])->assertUnprocessable()->assertJsonValidationErrors(self::INTERVAL);
        $this->assertSame(false, Setting::value(self::AUTOPLAY));
        $this->assertSame(6000, Setting::value(self::INTERVAL));
    }

    public function test_settings_writes_invalidate_warmed_homepage_and_write_audit(): void
    {
        $this->prepareSettings();
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('homepage_slider.autoplay', false);
        $admin = User::factory()->create(['role' => 'admin_it']);
        $this->actingAs($admin, 'sanctum')->putJson(self::ENDPOINT, ['settings' => [
            ['key' => self::AUTOPLAY, 'value' => 'true'], ['key' => self::INTERVAL, 'value' => '8500'],
        ]])->assertOk();
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()
            ->assertJsonPath('homepage_slider.autoplay', true)->assertJsonPath('homepage_slider.interval_ms', 8500);
        foreach ([self::AUTOPLAY, self::INTERVAL] as $key) {
            $this->assertDatabaseHas('audit_logs', [
                'user_id' => $admin->id, 'action_type' => 'update', 'record_type' => Setting::class,
                'record_id' => Setting::query()->where('key', $key)->value('id'),
            ]);
        }
    }

    public function test_guest_staff_and_public_host_cannot_change_playback_settings(): void
    {
        $this->prepareSettings();
        $payload = ['settings' => [['key' => self::AUTOPLAY, 'value' => true], ['key' => self::INTERVAL, 'value' => 9000]]];
        $this->putJson(self::ENDPOINT, $payload)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'staff_humas']), 'sanctum')
            ->putJson(self::ENDPOINT, $payload)->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->putJson('https://api.pn-tanahgrogot.go.id'.self::ENDPOINT, $payload)->assertNotFound();
        $this->assertSame(false, Setting::value(self::AUTOPLAY));
        $this->assertSame(6000, Setting::value(self::INTERVAL));
    }

    private function prepareSettings(): void
    {
        foreach ([self::AUTOPLAY => 'false', self::INTERVAL => '6000'] as $key => $value) {
            Setting::query()->updateOrCreate(['key' => $key], ['group' => 'homepage_slider', 'value' => $value, 'is_public' => true]);
        }
    }

    private function withDisposableSettings(callable $assertions): void
    {
        $path = database_path('migrations/2026_10_26_000002_add_homepage_slider_settings.php');
        $this->assertFileExists($path);
        $original = DB::getDefaultConnection();
        $connection = 'slider_settings_migration_test';
        config(['database.connections.'.$connection => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '']]);
        DB::purge($connection);
        DB::setDefaultConnection($connection);
        try {
            Schema::create('settings', function (Blueprint $table): void {
                $table->id();
                $table->string('group');
                $table->string('key')->unique();
                $table->text('value')->nullable();
                $table->boolean('is_public')->default(false);
                $table->timestamps();
            });
            $assertions(require $path);
        } finally {
            DB::setDefaultConnection($original);
            DB::purge($connection);
        }
    }
}
