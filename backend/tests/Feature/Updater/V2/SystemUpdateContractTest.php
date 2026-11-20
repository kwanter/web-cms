<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Http\Middleware\ValidateApiSignature;
use App\Models\SystemUpdate;
use App\Models\User;
use App\Repositories\EloquentSystemUpdateRepository;
use App\Support\ApiSignature\CanonicalQuery;
use App\Support\Updater\AppRequestSigner;
use App\Support\Updater\UserOperatorResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use WebCms\Updater\Contracts\OperatorIdentity;
use WebCms\Updater\Contracts\OperatorResolver;
use WebCms\Updater\Contracts\RequestSigner;
use WebCms\Updater\Contracts\SystemUpdateRecord;
use WebCms\Updater\Contracts\SystemUpdateRepository;
use WebCms\Updater\UpdaterServiceProvider;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\LifecycleStatus;

/**
 * Pins the contract ports that sever the updater package from App\ (ADR-001
 * next-step #1): the SystemUpdate record adapter, its repository, operator
 * identity resolver, and the request signer adapter.
 *
 * Interface method/attribute collisions must never break property access:
 * Eloquent resolves existing attributes before methods, but that MUST stay
 * pinned by test.
 */
final class SystemUpdateContractTest extends TestCase
{
    use RefreshDatabase;

    private function makeRecord(array $overrides = []): SystemUpdate
    {
        return SystemUpdate::create(array_merge([
            'version' => '6.1.0',
            'from_version' => '1.0.0',
            'status' => LifecycleStatus::STAGING_FRONTEND,
            'channel' => 'stable',
            'checksum' => str_repeat('a', 64),
            'artifact_path' => '/tmp/artifact.tar.gz',
            'manifest' => ['package_kind' => 'combined'],
        ], $overrides));
    }

    public function test_system_update_implements_record_interface(): void
    {
        $this->assertInstanceOf(SystemUpdateRecord::class, $this->makeRecord());
    }

    public function test_record_methods_return_attributes(): void
    {
        $update = $this->makeRecord();

        $this->assertSame($update->getKey(), $update->id());
        $this->assertSame(LifecycleStatus::STAGING_FRONTEND, $update->status());
        $this->assertSame('6.1.0', $update->version());
        $this->assertSame('1.0.0', $update->fromVersion());
        $this->assertSame(str_repeat('a', 64), $update->checksum());
        $this->assertSame('/tmp/artifact.tar.gz', $update->artifactPath());
        $this->assertSame(['package_kind' => 'combined'], $update->manifest());
    }

    public function test_record_methods_return_null_for_empty_nullable_attributes(): void
    {
        $update = $this->makeRecord([
            'version' => null,
            'from_version' => null,
            'checksum' => null,
            'artifact_path' => null,
            'manifest' => null,
        ]);

        $this->assertNull($update->version());
        $this->assertNull($update->fromVersion());
        $this->assertNull($update->checksum());
        $this->assertNull($update->artifactPath());
        $this->assertSame([], $update->manifest());
    }

    /**
     * id() must not silently map a missing key to 0 (an id that can never
     * exist in the table); the port contract requires a persisted row.
     */
    public function test_id_rejects_an_unpersisted_model(): void
    {
        $this->expectException(\LogicException::class);

        (new SystemUpdate)->id();
    }

    /**
     * Attribute-backed methods read via getAttributeValue(): when an
     * attribute is not loaded, bare property access ($this->status) routes
     * through relation resolution and re-enters the same method — infinite
     * recursion. Partial-select models must resolve without exploding.
     */
    public function test_record_methods_do_not_recurse_when_attributes_are_not_loaded(): void
    {
        $update = $this->makeRecord();

        $partial = SystemUpdate::query()->select('id')->findOrFail($update->getKey());

        $this->assertSame('', $partial->status());
        $this->assertNull($partial->version());
        $this->assertNull($partial->fromVersion());
        $this->assertNull($partial->checksum());
        $this->assertNull($partial->artifactPath());
        $this->assertSame([], $partial->manifest());
        $this->assertSame($update->getKey(), $partial->id());
    }

    public function test_persist_writes_attributes(): void
    {
        $update = $this->makeRecord();

        $update->persist(['error' => 'boom', 'status' => LifecycleStatus::FAILED]);

        $fresh = $update->refresh();
        $this->assertSame('boom', $fresh->error);
        $this->assertSame(LifecycleStatus::FAILED, $fresh->status());
    }

    public function test_append_log_appends_entry(): void
    {
        $update = $this->makeRecord();

        $update->appendLog('hello', ['k' => 'v']);

        $logs = $update->refresh()->logs;
        $this->assertIsArray($logs);
        $this->assertCount(1, $logs);
        $this->assertSame('hello', $logs[0]['message']);
        $this->assertSame(['k' => 'v'], $logs[0]['context']);
        $this->assertArrayHasKey('at', $logs[0]);
    }

    /**
     * The method/attribute collision regression: adding status()/version()/id()/
     * manifest() as real methods must not shadow Eloquent property access.
     */
    public function test_property_access_still_resolves_attributes_after_methods_exist(): void
    {
        $update = $this->makeRecord();

        $this->assertSame($update->status, $update->status());
        $this->assertSame($update->version, $update->version());
        $this->assertSame($update->id, $update->id());
        $this->assertSame($update->manifest, $update->manifest());
        $this->assertSame($update->from_version, $update->fromVersion());
        $this->assertSame($update->checksum, $update->checksum());
        $this->assertSame($update->artifact_path, $update->artifactPath());
    }

    public function test_repository_find_returns_record_or_null(): void
    {
        $repository = new EloquentSystemUpdateRepository;
        $update = $this->makeRecord();

        $found = $repository->find($update->getKey());
        $this->assertInstanceOf(SystemUpdateRecord::class, $found);
        $this->assertSame($update->getKey(), $found->id());

        $this->assertNull($repository->find(999_999));
    }

    public function test_repository_lock_for_update_returns_record_or_null(): void
    {
        $repository = new EloquentSystemUpdateRepository;
        $update = $this->makeRecord();

        $locked = $repository->lockForUpdate($update->getKey());
        $this->assertInstanceOf(SystemUpdateRecord::class, $locked);
        $this->assertSame($update->getKey(), $locked->id());

        $this->assertNull($repository->lockForUpdate(999_999));
    }

    public function test_repository_exists_with_status_in(): void
    {
        $repository = new EloquentSystemUpdateRepository;
        $this->makeRecord(['status' => LifecycleStatus::COMPLETED]);
        $this->makeRecord(['status' => LifecycleStatus::FAILED]);

        $this->assertTrue($repository->existsWithStatusIn([LifecycleStatus::COMPLETED]));
        $this->assertTrue($repository->existsWithStatusIn([LifecycleStatus::CLAIMED, LifecycleStatus::FAILED]));
        $this->assertFalse($repository->existsWithStatusIn([LifecycleStatus::QUEUED]));
    }

    public function test_repository_completed_latest_returns_completed_rows_latest_first(): void
    {
        $repository = new EloquentSystemUpdateRepository;
        $first = $this->makeRecord(['status' => LifecycleStatus::COMPLETED]);
        $second = $this->makeRecord(['status' => LifecycleStatus::COMPLETED]);
        $this->makeRecord(['status' => LifecycleStatus::FAILED]);
        $this->makeRecord(['status' => LifecycleStatus::STAGING_FRONTEND]);

        $ids = [];
        foreach ($repository->completedLatest() as $row) {
            $this->assertInstanceOf(SystemUpdateRecord::class, $row);
            $ids[] = $row->id();
        }

        $this->assertSame([$second->getKey(), $first->getKey()], $ids);
    }

    public function test_repository_implements_repository_interface(): void
    {
        $this->assertInstanceOf(SystemUpdateRepository::class, new EloquentSystemUpdateRepository);
    }

    public function test_operator_resolver_returns_null_without_authenticated_user(): void
    {
        $this->assertNull((new UserOperatorResolver)->current());
    }

    public function test_operator_resolver_exposes_identity_for_authenticated_user(): void
    {
        $user = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        $this->actingAs($user);

        $identity = (new UserOperatorResolver)->current();

        $this->assertInstanceOf(OperatorIdentity::class, $identity);
        $this->assertSame($user->getUserId(), $identity->id());
        $this->assertTrue($identity->isActive());
        $this->assertTrue($identity->isAdminIt());
    }

    public function test_operator_resolver_reports_inactive_non_admin_identity(): void
    {
        $user = User::factory()->create(['role' => 'staff_humas', 'is_active' => false]);
        $this->actingAs($user);

        $identity = (new UserOperatorResolver)->current();

        $this->assertInstanceOf(OperatorIdentity::class, $identity);
        $this->assertFalse($identity->isActive());
        $this->assertFalse($identity->isAdminIt());
    }

    public function test_signer_key_id_matches_build_v1_constant(): void
    {
        $this->assertSame(ValidateApiSignature::KEY_ID_BUILD_V1, (new AppRequestSigner)->keyId());
    }

    public function test_signer_legacy_headers_match_backend_probe_scheme(): void
    {
        $secret = 'legacy-runtime-secret';
        $timestamp = 1_700_000_000;

        $headers = (new AppRequestSigner)->headers(
            'legacy',
            'GET',
            '/api/v1/health',
            '',
            '',
            $timestamp,
            $secret,
        );

        $this->assertSame(['X-API-Timestamp', 'X-API-Signature'], array_keys($headers));
        $this->assertSame((string) $timestamp, $headers['X-API-Timestamp']);
        $this->assertSame(hash_hmac('sha256', implode('.', [
            (string) $timestamp,
            'GET',
            '/api/v1/health',
            CanonicalQuery::canonicalize(''),
            hash('sha256', ''),
        ]), $secret), $headers['X-API-Signature']);
    }

    public function test_signer_build_v1_headers_match_backend_probe_scheme(): void
    {
        $secret = str_repeat('ab', 32);
        $timestamp = 1_700_000_000;
        $rawQuery = 'b=2&a=1';

        $headers = (new AppRequestSigner)->headers(
            ValidateApiSignature::KEY_ID_BUILD_V1,
            'GET',
            '/api/v1/public/health',
            $rawQuery,
            '',
            $timestamp,
            $secret,
        );

        $this->assertSame(['X-API-Key-Id', 'X-API-Timestamp', 'X-API-Signature'], array_keys($headers));
        $this->assertSame(ValidateApiSignature::KEY_ID_BUILD_V1, $headers['X-API-Key-Id']);
        $this->assertSame((string) $timestamp, $headers['X-API-Timestamp']);

        $canonicalQuery = CanonicalQuery::canonicalize($rawQuery);
        $this->assertSame(hash_hmac('sha256', implode('.', [
            (string) $timestamp,
            ValidateApiSignature::KEY_ID_BUILD_V1,
            'GET',
            '/api/v1/public/health',
            $canonicalQuery,
            hash('sha256', ''),
        ]), $secret), $headers['X-API-Signature']);
    }

    /**
     * Hard-coded expectations, not CanonicalQuery::canonicalize() output:
     * AppRequestSigner delegates to CanonicalQuery, so comparing the two
     * against each other can never fail — a canonicalization regression
     * (wrong sort, wrong encoding) would change both sides identically.
     */
    public function test_signer_canonicalize_query_produces_expected_canonical_forms(): void
    {
        $signer = new AppRequestSigner;

        foreach ([
            '' => '',
            'b=2&a=1' => 'a=1&b=2',
            '?x=1&x=1&y=%20' => 'x=1&x=1&y=%20',
            'a=1&a=' => 'a=&a=1',
            'flag' => 'flag=',
        ] as $rawQuery => $expected) {
            $this->assertSame($expected, $signer->canonicalizeQuery($rawQuery));
        }
    }

    public function test_signer_canonicalize_query_wraps_malformed_query_exception(): void
    {
        $this->expectException(ControlPlaneException::class);

        (new AppRequestSigner)->canonicalizeQuery('a=%ZZ');
    }

    /**
     * Task 4 wiring: the package provider must be discovered via composer
     * extra.laravel.providers, and the app's bindings must win over the
     * provider's fail-fast defaults (which would throw UpdaterException on
     * resolution).
     */
    public function test_updater_service_provider_is_discovered_and_app_bindings_win(): void
    {
        $this->assertNotNull(app()->getProvider(UpdaterServiceProvider::class));

        $this->assertInstanceOf(EloquentSystemUpdateRepository::class, app(SystemUpdateRepository::class));
        $this->assertInstanceOf(UserOperatorResolver::class, app(OperatorResolver::class));
        $this->assertInstanceOf(AppRequestSigner::class, app(RequestSigner::class));
    }
}
