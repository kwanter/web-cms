<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\PackageManifestValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class PackageManifestValidatorTest extends TestCase
{
    private PackageManifestValidator $validator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->validator = new PackageManifestValidator;
        config(['updater.v2_enabled' => false, 'updater.v2.required_protocol' => 2]);
    }

    public function test_legacy_manifest_without_kind_or_protocol_is_eligible(): void
    {
        $this->validator->assertEligible(['version' => '1.0.0']);
        $this->assertFalse($this->validator->requiresTwoPhaseFrontend(['version' => '1.0.0']));
    }

    #[DataProvider('malformedProtocolProvider')]
    public function test_malformed_protocol_values_fail_closed(mixed $protocol): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'combined',
            'requires_updater_protocol' => $protocol,
            'version' => '2.0.0',
        ]);
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function malformedProtocolProvider(): array
    {
        return [
            'string' => ['2'],
            'bool_true' => [true],
            'bool_false' => [false],
            'float' => [2.5],
            'zero' => [0],
            'negative' => [-1],
            'null' => [null],
        ];
    }

    public function test_protocol_2_combined_fails_when_v2_disabled(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'combined',
            'requires_updater_protocol' => 2,
            'version' => '2.0.0',
        ]);
    }

    public function test_protocol_2_combined_eligible_when_v2_enabled(): void
    {
        config(['updater.v2_enabled' => true]);

        $manifest = $this->validCombinedManifest();

        $this->validator->assertEligible($manifest);
        $this->assertTrue($this->validator->requiresTwoPhaseFrontend($manifest));
    }

    public function test_combined_never_classified_two_phase_without_exact_protocol(): void
    {
        config(['updater.v2_enabled' => true, 'updater.v2.required_protocol' => 2]);

        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'combined',
            'requires_updater_protocol' => 1,
            'version' => '2.0.0',
        ]);
    }

    public function test_unknown_package_kind_is_rejected(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'mystery',
            'requires_updater_protocol' => 2,
        ]);
    }

    public function test_combined_without_protocol_is_rejected(): void
    {
        config(['updater.v2_enabled' => true]);

        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'combined',
            'version' => '2.0.0',
        ]);
    }

    public function test_protocol_without_kind_is_rejected(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'requires_updater_protocol' => 2,
            'version' => '2.0.0',
        ]);
    }

    public function test_backend_bootstrap_is_not_two_phase_frontend(): void
    {
        config(['updater.v2_enabled' => true]);

        $manifest = [
            'package_kind' => 'backend-bootstrap',
            'installs_updater_protocol' => 2,
        ];

        $this->assertFalse($this->validator->requiresTwoPhaseFrontend($manifest));
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible($manifest);
    }

    #[DataProvider('missingCombinedMemberProvider')]
    public function test_combined_missing_member_block_fails_closed(string $member): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        unset($manifest[$member]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage("missing required member block: {$member}");
        $this->validator->assertEligible($manifest);
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function missingCombinedMemberProvider(): array
    {
        return [
            'frontend' => ['frontend'],
            'backend' => ['backend'],
        ];
    }

    #[DataProvider('invalidRollbackSafeProvider')]
    public function test_combined_requires_strict_true_rollback_safe(mixed $rollbackSafe): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        $manifest['backend']['rollback_safe'] = $rollbackSafe;

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('backend.rollback_safe must be true');
        $this->validator->assertEligible($manifest);
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function invalidRollbackSafeProvider(): array
    {
        return [
            'absent' => [null],
            'false' => [false],
            'truthy integer' => [1],
            'truthy string' => ['true'],
        ];
    }

    #[DataProvider('invalidMigratesProvider')]
    public function test_combined_requires_migrates_boolean(mixed $migrates): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();

        if ($migrates === null) {
            unset($manifest['backend']['migrates']);
        } else {
            $manifest['backend']['migrates'] = $migrates;
        }

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('backend.migrates must be a boolean');
        $this->validator->assertEligible($manifest);
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function invalidMigratesProvider(): array
    {
        return [
            'absent' => [null],
            'integer' => [1],
            'string' => ['false'],
        ];
    }

    #[DataProvider('missingCombinedStagingFieldProvider')]
    public function test_combined_rejects_missing_staging_field_before_extraction(string $member, string $field): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        unset($manifest[$member][$field]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage("{$member}.{$field}");
        $this->validator->assertEligible($manifest);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function missingCombinedStagingFieldProvider(): array
    {
        return [
            'frontend commit' => ['frontend', 'commit'],
            'frontend checksum' => ['frontend', 'checksum'],
            'frontend build id' => ['frontend', 'build_id'],
            'frontend inventory' => ['frontend', 'inventory'],
            'backend commit' => ['backend', 'commit'],
            'backend checksum' => ['backend', 'checksum'],
            'backend source version' => ['backend', 'source_version'],
            'backend inventory' => ['backend', 'inventory'],
        ];
    }

    public function test_combined_rejects_unsafe_member_inventory_before_extraction(): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        $manifest['backend']['inventory'] = ['../../.env'];

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('backend.inventory contains unsafe path');
        $this->validator->assertEligible($manifest);
    }

    public function test_migrating_combined_requires_non_empty_migration_inventory(): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        $manifest['backend']['migrates'] = true;
        unset($manifest['backend']['migration_inventory']);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('migration_inventory is missing or empty');
        $this->validator->assertEligible($manifest);
    }

    public function test_migrating_combined_rejects_unsafe_migration_inventory_path(): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        $manifest['backend']['migrates'] = true;
        $manifest['backend']['migration_inventory'] = ['../../database.sqlite'];

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('contains unsafe path');
        $this->validator->assertEligible($manifest);
    }

    public function test_non_migrating_combined_does_not_require_migration_inventory(): void
    {
        config(['updater.v2_enabled' => true]);
        $manifest = $this->validCombinedManifest();
        unset($manifest['backend']['migration_inventory']);

        $this->validator->assertEligible($manifest);
        $this->assertTrue($this->validator->requiresTwoPhaseFrontend($manifest));
    }

    public function test_unsupported_higher_protocol_is_rejected(): void
    {
        config(['updater.v2_enabled' => true, 'updater.v2.required_protocol' => 2]);

        $this->expectException(ControlPlaneException::class);
        $this->validator->assertEligible([
            'package_kind' => 'combined',
            'requires_updater_protocol' => 99,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validCombinedManifest(): array
    {
        return [
            'package_kind' => 'combined',
            'requires_updater_protocol' => 2,
            'version' => '2.0.0',
            'frontend' => [
                'commit' => str_repeat('a', 40),
                'checksum' => str_repeat('b', 64),
                'build_id' => 'frontend-build-1',
                'inventory' => ['package.json'],
            ],
            'backend' => [
                'commit' => str_repeat('c', 40),
                'checksum' => str_repeat('d', 64),
                'source_version' => '1.0.0',
                'migrates' => false,
                'rollback_safe' => true,
                'inventory' => ['artisan'],
            ],
        ];
    }
}
