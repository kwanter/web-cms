<?php

namespace App\Jobs;

use App\Models\SystemUpdate;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use WebCms\Updater\ArtifactDownloader;
use WebCms\Updater\ArtifactVerifier;
use WebCms\Updater\GitHubReleaseClient;
use WebCms\Updater\ReleaseInstaller;
use WebCms\Updater\V2\LifecycleStatus;
use WebCms\Updater\V2\PackageManifestValidator;
use WebCms\Updater\VersionChecker;

/**
 * Download/verify dispatch for system updates.
 *
 * Holds the distinct dispatch lock (system-update-dispatch). For protocol-2
 * packages the dispatch lock is HELD THROUGH the facade's Phase-A claim (it is
 * not a mutation-order lock). A duplicate job that finds a durable post-claim
 * operation (status + operation ID) returns without rewriting; a status-only
 * staging without an operation ID is treated as pre-claim and may resume.
 *
 * Legacy packages: the public ReleaseInstaller owns the shared mutation lock
 * for its complete backup/install/smoke section — this job does NOT also hold
 * it. Missing-row lookup and every post-acquisition action are inside cleanup.
 */
class RunSystemUpdate implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(public int $updateId)
    {
        $this->onQueue((string) config('updater.queue', 'updates'));
    }

    public function handle(
        GitHubReleaseClient $github,
        ArtifactDownloader $downloader,
        ArtifactVerifier $verifier,
        VersionChecker $versions,
        ReleaseInstaller $installer,
        PackageManifestValidator $packages,
    ): void {
        $lock = Cache::lock(
            (string) config('updater.v2.dispatch_lock', 'system-update-dispatch'),
            (int) config('updater.v2.dispatch_lock_lease_seconds', 1800),
        );
        if (! $lock->get()) {
            // Lock contention is retryable, not terminal: release with a delay
            // instead of permanently failing the job (tries=3).
            if ($this->attempts() >= $this->tries) {
                throw new \RuntimeException('Another update download/dispatch is already running.');
            }
            $this->release(300);

            return;
        }

        try {
            $update = SystemUpdate::find($this->updateId);
            if ($update === null) {
                throw new \RuntimeException("SystemUpdate row {$this->updateId} not found; nothing to dispatch.");
            }

            // Durable dispatch state: inspect BOTH status and operation ID. A
            // status-only staging without an operation ID is pre-claim and may
            // resume. A durable post-claim operation is never rewritten.
            $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
            $hasOperationId = is_string($manifest['operation_id'] ?? null) && $manifest['operation_id'] !== '';
            if ($hasOperationId && in_array((string) $update->status, LifecycleStatus::postClaimResumable(), true)) {
                $update->appendLog('Duplicate dispatch detected; durable operation left untouched.', [
                    'status' => $update->status,
                    'operation_id' => $manifest['operation_id'],
                ]);

                return;
            }

            $release = $github->latest();
            $authHeaders = $github->authHeaders();
            $manifestUrl = $release['manifest']['url'] ?? null;
            $manifestHeaders = $release['manifest']
                ? array_merge($authHeaders, $release['manifest']['accept'] ? ['Accept' => $release['manifest']['accept']] : [])
                : $authHeaders;
            $manifestFromAsset = false;
            if ($manifestUrl) {
                $raw = $downloader->downloadText($manifestUrl, $manifestHeaders);
                $manifest = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
                $manifestFromAsset = true;
            } else {
                $manifest = ['version' => $release['version']];
            }
            $manifest['version'] ??= $release['version'];

            $requested = ltrim((string) $update->version, 'v');
            $resolved = ltrim((string) $manifest['version'], 'v');
            if ($requested !== '' && $requested !== $resolved) {
                throw new \RuntimeException("Requested version {$requested} but manifest reports {$resolved}. Refusing to install.");
            }

            $packages->assertEligible($manifest);
            $versions->assertCompatible($manifest);
            $update->forceFill(['version' => $manifest['version'], 'release_url' => $release['release_url'], 'manifest' => $manifest, 'status' => 'downloading'])->save();

            $artifactHeaders = array_merge($authHeaders, $release['artifact']['accept'] ? ['Accept' => $release['artifact']['accept']] : []);
            $artifact = $downloader->download($release['artifact']['url'], $release['artifact']['name'], $artifactHeaders);

            $checksumHeaders = array_merge($authHeaders, $release['checksum']['accept'] ? ['Accept' => $release['checksum']['accept']] : []);
            $checksum = $downloader->downloadText($release['checksum']['url'], $checksumHeaders);

            $update->forceFill(['artifact_path' => $artifact, 'status' => 'verifying'])->save();
            $actual = $verifier->verifyChecksum($artifact, $checksum);

            // AUD-40 (A1): signature verification ALWAYS runs. ArtifactVerifier
            // decides: enabled updater + empty key fails closed (checksum-only
            // downgrade); disabled updater + empty key skips. A configured key
            // without a .sig asset is a release-pipeline mismatch.
            $sigAsset = $release['signature'] ?? null;
            $signature = '';
            if ($sigAsset !== null) {
                $sigHeaders = array_merge($authHeaders, $sigAsset['accept'] ? ['Accept' => $sigAsset['accept']] : []);
                $signature = $downloader->downloadText($sigAsset['url'], $sigHeaders);
            } elseif ((string) config('updater.release_signing_public_key', '') !== '') {
                throw new \RuntimeException(
                    'Release signature verification is enabled (UPDATER_RELEASE_SIGNING_PUBLIC_KEY set) but the release has no .sig asset. '
                    .'Ensure UPDATER_SIGNING_PRIVATE_KEY is configured in the release workflow so releases are signed; '
                    .'otherwise remove the public key to keep updates unsigned.'
                );
            }
            $verifier->verifySignature($actual, $signature);

            $verifier->assertTarSafe($artifact);

            // TICKET-04: when routing used a separate, UNSIGNED manifest.json
            // release asset, prove it matches the authenticated copy embedded
            // in the now-signature-verified tarball. A mismatch means the
            // separate asset was tampered with — abort before any install or
            // mutation. Pure legacy packages (no manifest asset) carry only a
            // synthesized {version} and have nothing to cross-check.
            if ($manifestFromAsset) {
                $verifier->verifyManifestMatchesArtifact($artifact, $manifest);
            }

            // Combined protocol-2 packages never use legacy install/smoke/complete.
            // Dispatch lock is HELD THROUGH the facade's Phase-A claim (it is not
            // a mutation-order lock). Never persist staging_frontend without an
            // operation ID — the facade claims first.
            if ($packages->requiresTwoPhaseFrontend($manifest)) {
                $update->forceFill(['checksum' => $actual])->save();
                // Dispatch held; facade stage() acquires its own mutation locks.
                $installer->install($update, $artifact);

                return;
            }

            if (isset($manifest['package_kind']) || isset($manifest['requires_updater_protocol'])) {
                throw new \RuntimeException('Package kind/protocol is not eligible for legacy in-place installation.');
            }

            // Legacy mutation: ReleaseInstaller owns the shared mutation lock for
            // the complete backup/install/smoke/finalization section. Pass the
            // already-verified artifact; the installer runs the full section
            // under one lock. Release the dispatch lock first so the two never nest.
            $update->forceFill(['checksum' => $actual])->save();
            $this->quietRelease($lock);
            $installer->install($update, $artifact);
        } catch (\Throwable $e) {
            $update = SystemUpdate::find($this->updateId);
            if ($update !== null) {
                // Post-claim protocol-2 work is resumable; never overwrite with terminal failed.
                if (! in_array((string) $update->status, LifecycleStatus::postClaimResumable(), true)) {
                    $update->forceFill(['status' => 'failed', 'error' => $e->getMessage(), 'finished_at' => now()])->save();
                } else {
                    $update->forceFill(['error' => $e->getMessage()])->save();
                }
                $update->appendLog('Update failed.', ['error' => $e->getMessage(), 'status' => $update->status]);
            }
            throw $e;
        } finally {
            $this->quietRelease($lock);
        }
    }

    private function quietRelease(Lock $lock): void
    {
        try {
            $lock->release();
        } catch (\Throwable) {
            // already released
        }
    }
}
