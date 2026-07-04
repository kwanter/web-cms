<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

/**
 * PII minimization regression coverage (audit F8).
 *
 * New visitor events must NOT store a raw IP address or the full raw
 * User-Agent string. The IP column carries a keyed-HMAC pseudonym (≤45 chars
 * to fit the string(45) schema), the UA column carries a coarse family label
 * (or null), and session_hash is a keyed HMAC so it is not a plain SHA-256
 * dictionary target. session_hash stays deterministic for equivalent inputs
 * so distinct-visitor rollup still works.
 */
class VisitorPiiMinimizationTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private const RAW_IP = '203.0.113.42';

    private const RAW_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15 BuildXYZ-distinctive-token-98765';

    public function test_raw_ip_is_not_stored(): void
    {
        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ], [
            'REMOTE_ADDR' => self::RAW_IP,
            'User-Agent' => self::RAW_UA,
        ])->assertAccepted();

        $event = VisitorEvent::query()->firstOrFail();
        $ipColumn = (string) $event->ip_address;

        $this->assertNotSame(self::RAW_IP, $ipColumn);
        $this->assertStringNotContainsString(self::RAW_IP, $ipColumn, 'Raw IP must not appear anywhere in the ip_address column.');
        // Keyed HMAC, base64url-encoded (43 chars) so it fits the existing
        // string(45) column without a schema migration.
        $this->assertLessThanOrEqual(45, strlen($ipColumn));
        $this->assertSame(43, strlen($ipColumn), 'HMAC-SHA256 base64url is 43 chars; if this changes, confirm it still fits string(45).');
    }

    public function test_distinctive_raw_user_agent_token_is_not_preserved(): void
    {
        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ], [
            'REMOTE_ADDR' => self::RAW_IP,
            'User-Agent' => self::RAW_UA,
        ])->assertAccepted();

        $event = VisitorEvent::query()->firstOrFail();
        $uaColumn = (string) $event->user_agent;

        // Coarse family only — distinctive raw tokens (build id, OS version,
        // locale, full version strings) must not survive.
        $this->assertStringNotContainsString('BuildXYZ-distinctive-token-98765', $uaColumn);
        $this->assertStringNotContainsString('17.2', $uaColumn);
        $this->assertStringNotContainsString('Macintosh', $uaColumn);
    }

    public function test_session_hash_is_stable_for_equivalent_requests(): void
    {
        // Same IP + UA on different paths => same session_hash (one visitor,
        // multiple page views). The rollup uses COUNT(DISTINCT session_hash).
        $headers = ['REMOTE_ADDR' => self::RAW_IP, 'User-Agent' => self::RAW_UA];

        $this->signedPostJson('/api/v1/public/visitors', ['path' => '/'], $headers)->assertAccepted();
        $this->signedPostJson('/api/v1/public/visitors', ['path' => '/berita'], $headers)->assertAccepted();

        $hashes = VisitorEvent::query()->pluck('session_hash')->unique();
        $this->assertCount(1, $hashes, 'Equivalent visitor inputs must produce a stable session_hash.');

        // Not a plain SHA-256 of the raw IP+UA: a keyed HMAC (base64url)
        // differs from hash('sha256', ...) and a different salt yields a
        // different value, so it is not a generic dictionary target.
        $plain = hash('sha256', self::RAW_IP.'|'.self::RAW_UA);
        $this->assertNotSame($plain, $hashes->first(), 'session_hash must be keyed, not a plain SHA-256 dictionary target.');
    }

    public function test_session_hash_changes_when_salt_changes(): void
    {
        // A keyed HMAC is server-specific: rotating the salt re-identifies
        // visitors, which a plain SHA-256 would not.
        $headers = ['REMOTE_ADDR' => self::RAW_IP, 'User-Agent' => self::RAW_UA];
        $this->signedPostJson('/api/v1/public/visitors', ['path' => '/'], $headers)->assertAccepted();
        $firstHash = VisitorEvent::query()->value('session_hash');

        config(['app.visitor_pseudonym_salt' => 'rotated-salt-'.bin2hex(random_bytes(8))]);
        $this->signedPostJson('/api/v1/public/visitors', ['path' => '/about'], $headers)->assertAccepted();
        $secondHash = VisitorEvent::query()->orderByDesc('id')->value('session_hash');

        $this->assertNotSame($firstHash, $secondHash, 'Rotating the salt must change the pseudonym.');
    }

    public function test_purge_scheduling_remains_intact(): void
    {
        // Purge behavior is unchanged by minimization. Smoke-test that the
        // scheduled purge command still runs and clears old rows.
        VisitorEvent::query()->create([
            'session_hash' => 'pseudonym',
            'path' => '/',
            'ip_address' => 'pseudonym',
            'user_agent' => 'other',
            'visited_at' => now()->subYear(),
        ]);

        $this->artisan('visitors:purge')->assertSuccessful();
        $this->assertSame(0, VisitorEvent::query()->count());
    }
}
