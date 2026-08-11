<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Services\Updater\V2\ControlPlaneException;

/**
 * Stateless identity + immutable-snapshot assertions for updater-v2.
 *
 * Pure functions over manifest/identity/claimed/pending arrays. No lock
 * access, no DB writes, no mutation-window state — the coordinator invokes
 * them inside the held-lock window.
 *
 * (ponytail: only the coordinator-private assertions that were safe to move
 * as statics live here. Assertions that touch rows, the journal, or live
 * trees stay with their owning phase service.)
 */
final class IdentityAssertions
{
    private const IDENTITY_FIELDS = ['role', 'operation_id', 'build_id', 'digest', 'path'];

    private const SNAPSHOT_FIELDS = [
        'artifact_path', 'artifact_checksum', 'package_kind', 'requires_updater_protocol',
        'version', 'live_path', 'live_build_id', 'operation_id',
    ];

    private function __construct() {}

    /**
     * @param  array<string, mixed>  $expected
     * @param  array<string, mixed>  $actual
     */
    public static function sameIdentity(array $expected, array $actual): bool
    {
        foreach (['role', 'operation_id', 'build_id', 'digest'] as $field) {
            if (! hash_equals((string) ($expected[$field] ?? ''), (string) ($actual[$field] ?? ''))) {
                return false;
            }
        }

        return true;
    }

    public static function isFullIdentityRecord(mixed $identity): bool
    {
        if (! is_array($identity)) {
            return false;
        }

        foreach (self::IDENTITY_FIELDS as $field) {
            if (! is_string($identity[$field] ?? null) || $identity[$field] === '') {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $identity
     */
    public static function assertFullIdentityRecord(array $identity, string $label): void
    {
        foreach (self::IDENTITY_FIELDS as $field) {
            $value = $identity[$field] ?? '';
            if (! is_string($value) && ! is_int($value)) {
                throw new ControlPlaneException("{$label} missing required field {$field}.");
            }
            if ((string) $value === '') {
                throw new ControlPlaneException("{$label} missing required field {$field}.");
            }
        }
    }

    /**
     * @param  array<string, mixed>  $pending
     */
    public static function canonicalPendingDigest(array $pending): string
    {
        return hash('sha256', json_encode([
            'operation_id' => (string) ($pending['operation_id'] ?? ''),
            'artifact_path' => (string) ($pending['artifact_path'] ?? ''),
            'artifact_checksum' => (string) ($pending['artifact_checksum'] ?? ''),
            'package_kind' => $pending['package_kind'] ?? null,
            'requires_updater_protocol' => $pending['requires_updater_protocol'] ?? null,
            'version' => $pending['version'] ?? null,
            'live_path' => (string) ($pending['live_path'] ?? ''),
            'live_build_id' => (string) ($pending['live_build_id'] ?? ''),
        ], JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array<string, mixed>  $claimed
     */
    public static function canonicalClaimedDigest(array $claimed): string
    {
        $prior = is_array($claimed['prior_live_identity'] ?? null) ? $claimed['prior_live_identity'] : [];

        return hash('sha256', json_encode([
            'operation_id' => (string) ($claimed['operation_id'] ?? ''),
            'artifact_path' => (string) ($claimed['artifact_path'] ?? ''),
            'artifact_checksum' => (string) ($claimed['artifact_checksum'] ?? ''),
            'package_kind' => $claimed['package_kind'] ?? null,
            'requires_updater_protocol' => $claimed['requires_updater_protocol'] ?? null,
            'version' => $claimed['version'] ?? null,
            'live_path' => (string) ($claimed['live_path'] ?? ''),
            'live_build_id' => (string) ($claimed['live_build_id'] ?? ''),
            'prior_live_identity' => [
                'role' => (string) ($prior['role'] ?? ''),
                'operation_id' => (string) ($prior['operation_id'] ?? ''),
                'build_id' => (string) ($prior['build_id'] ?? ''),
                'digest' => (string) ($prior['digest'] ?? ''),
                'path' => (string) ($prior['path'] ?? ''),
            ],
        ], JSON_THROW_ON_ERROR));
    }

    public static function canonicalManifestDigest(mixed $kind, mixed $protocol, mixed $version): string
    {
        return hash('sha256', json_encode([
            'package_kind' => $kind,
            'requires_updater_protocol' => $protocol,
            'version' => $version,
        ], JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    public static function assertClaimedSnapshotFields(array $manifest, string $callerArtifactPath): void
    {
        $claimed = $manifest['claimed_snapshot'] ?? null;
        if (! is_array($claimed)) {
            throw new ControlPlaneException('Immutable claimed_snapshot is missing; refusing.');
        }
        self::assertFullIdentityRecord($claimed['prior_live_identity'] ?? [], 'claimed_snapshot.prior_live_identity');
        if ($callerArtifactPath !== '' && ! hash_equals((string) $claimed['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match claimed_snapshot.');
        }
        foreach (self::SNAPSHOT_FIELDS as $field) {
            $cval = $claimed[$field] ?? '';
            if ((is_string($cval) || is_int($cval)) === false || (string) $cval === '') {
                throw new ControlPlaneException("claimed_snapshot missing {$field}.");
            }
            $manifestField = match ($field) {
                'live_build_id' => 'live_build_id_at_stage',
                default => $field,
            };
            $actual = $manifest[$manifestField] ?? null;
            if ($actual !== null && $actual !== '' && ! hash_equals((string) $claimed[$field], (string) $actual)) {
                throw new ControlPlaneException("Manifest {$manifestField} does not match claimed_snapshot.");
            }
        }
        $recomputed = self::canonicalClaimedDigest($claimed);
        if (! hash_equals((string) ($claimed['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('claimed_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    public static function assertPendingSnapshotFields(array $manifest, string $callerArtifactPath): void
    {
        $pending = $manifest['pending_snapshot'] ?? null;
        if (! is_array($pending)) {
            throw new ControlPlaneException('Immutable pending_snapshot is missing; refusing.');
        }
        if ($callerArtifactPath !== '' && ! hash_equals((string) $pending['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match pending_snapshot.');
        }
        foreach (self::SNAPSHOT_FIELDS as $field) {
            $pval = $pending[$field] ?? '';
            if ((is_string($pval) || is_int($pval)) === false || (string) $pval === '') {
                throw new ControlPlaneException("pending_snapshot missing {$field}.");
            }
        }
        $recomputed = self::canonicalPendingDigest($pending);
        if (! hash_equals((string) ($pending['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('pending_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }
}
