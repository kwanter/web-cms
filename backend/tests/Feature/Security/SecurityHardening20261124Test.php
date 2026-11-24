<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\AuditLog;
use App\Models\MediaFile;
use App\Models\Setting;
use App\Models\User;
use App\Services\Integrations\YoutubeSyncService;
use App\Services\Media\MediaFileService;
use App\Support\SippPushToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SecurityHardening20261124Test extends TestCase
{
    use RefreshDatabase;

    public function test_sipp_push_token_is_rejected_on_interactive_admin_and_auth_routes(): void
    {
        $admin = User::factory()->admin()->create(['password' => 'OldStrongPass123']);
        $token = $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/auth/user')->assertForbidden();
        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertForbidden();
        $this->withToken($token)->putJson('/api/v1/auth/password', [
            'current_password' => 'OldStrongPass123',
            'password' => 'NewStrongPass123',
            'password_confirmation' => 'NewStrongPass123',
        ])->assertForbidden();
        $this->withToken($token)->getJson('/api/v1/admin/users')->assertForbidden();
        $this->withToken($token)->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->withToken($token)->getJson('/api/v1/admin/audit-logs')->assertForbidden();
    }

    public function test_stateless_push_import_requires_sipp_push_ability_and_rejects_session_auth(): void
    {
        $admin = User::factory()->admin()->create();
        $narrowToken = $admin->createToken('unrelated', ['posts:read'])->plainTextToken;
        $wildcardToken = $admin->createToken('wildcard', ['*'])->plainTextToken;

        $this->withToken($narrowToken)
            ->getJson('/api/v1/admin/case-statistics/import-capabilities')
            ->assertForbidden();

        $this->withToken($wildcardToken)
            ->getJson('/api/v1/admin/case-statistics/import-capabilities')
            ->assertForbidden();

        $this->actingAs($admin, 'web')
            ->getJson('/api/v1/admin/case-statistics/import-capabilities')
            ->assertForbidden();

        $this->app['auth']->forgetGuards();

        $pushToken = $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;
        $this->withToken($pushToken)
            ->getJson('/api/v1/admin/case-statistics/import-capabilities')
            ->assertOk();
    }

    public function test_audit_logger_redacts_secret_setting_values_while_keeping_public_settings(): void
    {
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin, 'web');

        foreach (['sipp_api_key', 'youtube_api_key', 'status_page_token'] as $secretKey) {
            $setting = Setting::query()->updateOrCreate(
                ['key' => $secretKey],
                ['group' => 'integrations', 'value' => 'initial-value', 'is_public' => false],
            );
            $secretValue = "super-secret-{$secretKey}-value";
            $setting->update(['value' => $secretValue]);

            $log = AuditLog::query()
                ->where('record_type', Setting::class)
                ->where('record_id', $setting->id)
                ->latest('id')
                ->first();

            $this->assertNotNull($log);
            $this->assertSame('[REDACTED]', $log->changes_json['value'] ?? null);
            $this->assertStringNotContainsString($secretValue, json_encode($log->changes_json));
        }

        $publicSetting = Setting::query()->updateOrCreate(
            ['key' => 'site_title'],
            ['group' => 'general', 'value' => 'Old Title', 'is_public' => true],
        );
        $publicSetting->update(['value' => 'PN Tanah Grogot Updated']);

        $publicLog = AuditLog::query()
            ->where('record_type', Setting::class)
            ->where('record_id', $publicSetting->id)
            ->latest('id')
            ->first();

        $this->assertSame('PN Tanah Grogot Updated', $publicLog?->changes_json['value'] ?? null);

        $themeSetting = Setting::query()->updateOrCreate(
            ['key' => 'theme_tokens'],
            ['group' => 'theme', 'value' => '{"brand":"#8f4b22"}', 'is_public' => true],
        );
        $themeSetting->update(['value' => '{"brand":"#0f766e"}']);

        $themeLog = AuditLog::query()
            ->where('record_type', Setting::class)
            ->where('record_id', $themeSetting->id)
            ->latest('id')
            ->first();

        $this->assertSame('{"brand":"#0f766e"}', $themeLog?->changes_json['value'] ?? null);
    }

    public function test_user_deactivation_and_demotion_revoke_personal_access_tokens(): void
    {
        $actor = User::factory()->admin()->create();
        $target = User::factory()->admin()->create();
        $token = $target->createToken('office-sync', SippPushToken::abilities());

        $this->actingAs($actor, 'web')
            ->putJson("/api/v1/admin/users/{$target->id}", ['is_active' => false])
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token->accessToken->id]);

        $target->update(['is_active' => true]);
        $demoteToken = $target->createToken('office-sync', SippPushToken::abilities());

        $this->actingAs($actor, 'web')
            ->putJson("/api/v1/admin/users/{$target->id}", ['role' => 'staff_humas'])
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $demoteToken->accessToken->id]);

        $adminTwo = User::factory()->admin()->create(['password' => 'OldAdminPass123']);
        $genericToken = $adminTwo->createToken('generic-api', ['*']);
        $pushToken = $adminTwo->createToken('office-sync', SippPushToken::abilities());

        $this->actingAs($actor, 'web')
            ->putJson("/api/v1/admin/users/{$adminTwo->id}", ['password' => 'NewAdminPass123'])
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $genericToken->accessToken->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $pushToken->accessToken->id]);
    }

    public function test_staff_cannot_trash_another_users_media_file(): void
    {
        $owner = User::factory()->staff()->create();
        $otherStaff = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $owner->id]);

        $this->actingAs($otherStaff, 'web')
            ->postJson("/api/v1/admin/media-files/{$file->id}/trash")
            ->assertForbidden();

        $this->assertNull($file->fresh()->deleted_at);
    }

    public function test_survey_and_gallery_reject_non_http_url_schemes_and_bulk_download_caps_ids(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'web')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'skm',
                'period' => '2026-Q4',
                'score' => 95,
                'max_score' => 100,
                'link_detail' => 'javascript:alert(1)',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['link_detail']);

        $this->actingAs($admin, 'web')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'skm',
                'period' => '2026-Q4',
                'score' => 95,
                'max_score' => 100,
                'link_detail' => '//evil.example/phish',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['link_detail']);

        $this->actingAs($admin, 'web')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'Unsafe embed',
                'media_type' => 'youtube_embed',
                'is_active' => true,
                'embed_url' => 'javascript://youtube.com/%0aalert(1)',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['embed_url']);

        $this->actingAs($admin, 'web')
            ->postJson('/api/v1/admin/media-files/bulk-download', [
                'ids' => range(1, 51),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['ids']);
    }

    public function test_youtube_sync_rejects_malformed_video_ids_and_normalizes_thumbnails(): void
    {
        Http::fake([
            'https://1.1.1.1/feed.xml' => Http::response(
                '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://1.1.1.1/xml/schemas/2015">'
                .'<entry><yt:videoId>../../evil?x=1</yt:videoId><title>Bad</title></entry>'
                .'<entry><yt:videoId>goodVideo01</yt:videoId><title>Good</title><media:group><media:thumbnail url="javascript:alert(1)"/></media:group></entry>'
                .'</feed>',
                200,
                ['Content-Type' => 'application/xml'],
            ),
        ]);

        Setting::query()->updateOrCreate(['key' => 'youtube_api_key'], ['group' => 'integrations', 'value' => '', 'is_public' => false]);

        $count = app(YoutubeSyncService::class)->sync('https://1.1.1.1/feed.xml');

        $this->assertSame(1, $count);
        $this->assertDatabaseMissing('youtube_items', ['video_id' => '../../evil?x=1']);
        $this->assertDatabaseHas('youtube_items', [
            'video_id' => 'goodVideo01',
            'thumbnail_url' => 'https://i.ytimg.com/vi/goodVideo01/hqdefault.jpg',
        ]);
    }

    public function test_audit_log_scrub_migration_redacts_historical_secret_settings_only(): void
    {
        $secretSetting = Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'current-key', 'is_public' => false],
        );
        $publicSetting = Setting::query()->updateOrCreate(
            ['key' => 'site_title'],
            ['group' => 'general', 'value' => 'PN Tanah Grogot', 'is_public' => true],
        );

        $secretLog = AuditLog::query()->create([
            'action_type' => 'update',
            'module' => 'settings',
            'record_type' => Setting::class,
            'record_id' => $secretSetting->id,
            'changes_json' => ['value' => 'leaked-old-sipp-key'],
        ]);
        $publicLog = AuditLog::query()->create([
            'action_type' => 'update',
            'module' => 'settings',
            'record_type' => Setting::class,
            'record_id' => $publicSetting->id,
            'changes_json' => ['value' => 'PN Tanah Grogot'],
        ]);

        $migration = require database_path('migrations/2026_11_24_000001_redact_secret_setting_audit_logs.php');
        $migration->up();

        $this->assertSame('[REDACTED]', $secretLog->fresh()?->changes_json['value'] ?? null);
        $this->assertSame('PN Tanah Grogot', $publicLog->fresh()?->changes_json['value'] ?? null);
    }

    public function test_survey_rejects_backslash_whitespace_and_bare_scheme_link_detail_and_accepts_valid_links(): void
    {
        $admin = User::factory()->admin()->create();

        foreach (['/\\evil.com', 'https://', "https://example.com\nfoo", '/path with spaces'] as $bad) {
            $this->actingAs($admin, 'web')
                ->postJson('/api/v1/admin/surveys', [
                    'survey_type' => 'skm',
                    'period' => '2026-Q4',
                    'score' => 95,
                    'max_score' => 100,
                    'link_detail' => $bad,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['link_detail']);
        }

        $this->actingAs($admin, 'web')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'skm',
                'period' => '2026-Q4',
                'score' => 95,
                'max_score' => 100,
                'link_detail' => '/survei/detail?tahun=2026',
            ])
            ->assertCreated();
    }

    public function test_bulk_zip_rejects_cumulative_size_above_250_mb(): void
    {
        Storage::fake('public');
        $admin = User::factory()->admin()->create();

        foreach (['part-1.bin', 'part-2.bin'] as $name) {
            $fullPath = Storage::disk('public')->path($name);
            $fp = fopen($fullPath, 'wb');
            $this->assertNotFalse($fp);
            ftruncate($fp, 130 * 1024 * 1024);
            fclose($fp);
        }

        $files = collect([
            MediaFile::factory()->create(['disk' => 'public', 'path' => 'part-1.bin', 'original_name' => 'part-1.bin', 'uploaded_by' => $admin->id]),
            MediaFile::factory()->create(['disk' => 'public', 'path' => 'part-2.bin', 'original_name' => 'part-2.bin', 'uploaded_by' => $admin->id]),
        ]);

        $result = app(MediaFileService::class)->buildBulkZip($files);

        $this->assertFalse($result['ok']);
        $this->assertSame(422, $result['status']);
    }

    public function test_youtube_sync_via_api_rejects_malformed_video_ids_and_normalizes_thumbnails(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_feed_url'],
            ['group' => 'integrations', 'value' => 'https://www.youtube.com/feeds/videos.xml?channel_id=UC6YELo56YyIEIhLoZ4etmg', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_api_key'],
            ['group' => 'integrations', 'value' => 'test-api-key', 'is_public' => false],
        );

        Http::fake([
            'https://www.googleapis.com/youtube/v3/channels*' => Http::response([
                'items' => [['snippet' => ['title' => 'PN Tanah Grogot']]],
            ]),
            'https://www.googleapis.com/youtube/v3/playlistItems*' => Http::response([
                'items' => [
                    [
                        'snippet' => [
                            'title' => 'Bad API Video',
                            'resourceId' => ['videoId' => '../bad?x=1'],
                        ],
                    ],
                    [
                        'snippet' => [
                            'title' => 'Good API Video',
                            'description' => 'Valid',
                            'publishedAt' => '2026-11-24T01:00:00Z',
                            'resourceId' => ['videoId' => 'goodApi01'],
                            'thumbnails' => ['medium' => ['url' => 'javascript:alert(1)']],
                        ],
                    ],
                ],
            ]),
        ]);

        $count = app(YoutubeSyncService::class)->sync();

        $this->assertSame(1, $count);
        $this->assertDatabaseMissing('youtube_items', ['video_id' => '../bad?x=1']);
        $this->assertDatabaseHas('youtube_items', [
            'video_id' => 'goodApi01',
            'thumbnail_url' => 'https://i.ytimg.com/vi/goodApi01/hqdefault.jpg',
        ]);
    }

    public function test_file_session_driver_invalidates_stale_session_after_password_change_and_rejects_deactivated_me(): void
    {
        config(['session.driver' => 'file']);
        $user = User::factory()->staff()->create(['password' => 'OldStrongPass123']);

        $this->postJson('/api/v1/auth/login', [
            'nip' => $user->nip,
            'password' => 'OldStrongPass123',
        ])->assertOk();

        $this->getJson('/api/v1/auth/user')->assertOk();

        // Simulate password reset by another process/admin while keeping old browser session cookie.
        $user->forceFill(['password' => 'ResetStrongPass123'])->save();

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/admin/posts')->assertUnauthorized();

        // Re-login with new password, then verify deactivated user is rejected at /api/v1/auth/user.
        $this->postJson('/api/v1/auth/login', [
            'nip' => $user->nip,
            'password' => 'ResetStrongPass123',
        ])->assertOk();

        $user->forceFill(['is_active' => false])->save();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/auth/user')->assertUnauthorized();
    }
}
