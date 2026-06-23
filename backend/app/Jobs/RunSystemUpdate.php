<?php

namespace App\Jobs;

use App\Models\SystemUpdate;
use App\Services\Updater\ArtifactDownloader;
use App\Services\Updater\ArtifactVerifier;
use App\Services\Updater\BackupManager;
use App\Services\Updater\GitHubReleaseClient;
use App\Services\Updater\ReleaseInstaller;
use App\Services\Updater\SmokeTester;
use App\Services\Updater\VersionChecker;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;

class RunSystemUpdate implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(public int $updateId)
    {
        $this->onQueue((string) config('updater.queue', 'updates'));
    }

    public function handle(GitHubReleaseClient $github, ArtifactDownloader $downloader, ArtifactVerifier $verifier, VersionChecker $versions, BackupManager $backup, ReleaseInstaller $installer, SmokeTester $smoke): void
    {
        $lock = Cache::lock('system-update', 1800);
        if (! $lock->get()) {
            throw new \RuntimeException('Another update is already running.');
        }
        $update = SystemUpdate::findOrFail($this->updateId);
        try {
            $release = $github->latest();
            $authHeaders = $github->authHeaders();
            $manifestUrl = $release['manifest']['url'] ?? null;
            $manifestHeaders = $release['manifest']
                ? array_merge($authHeaders, $release['manifest']['accept'] ? ['Accept' => $release['manifest']['accept']] : [])
                : $authHeaders;
            // Strict manifest parse — invalid JSON must fail, not silently default.
            if ($manifestUrl) {
                $raw = $downloader->downloadText($manifestUrl, $manifestHeaders);
                $manifest = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
            } else {
                $manifest = ['version' => $release['version']];
            }
            $manifest['version'] ??= $release['version'];
            // Enforce requested version: admin clicks "install 1.5.0" — they get
            // 1.5.0, not whatever GitHub reports as latest. Empty/null request
            // is allowed (uses latest from GitHub).
            $requested = ltrim((string) $update->version, 'v');
            $resolved = ltrim((string) $manifest['version'], 'v');
            if ($requested !== '' && $requested !== $resolved) {
                throw new \RuntimeException("Requested version {$requested} but manifest reports {$resolved}. Refusing to install.");
            }
            $versions->assertCompatible($manifest);
            $update->forceFill(['version' => $manifest['version'], 'release_url' => $release['release_url'], 'manifest' => $manifest, 'status' => 'downloading'])->save();

            $artifactHeaders = array_merge($authHeaders, $release['artifact']['accept'] ? ['Accept' => $release['artifact']['accept']] : []);
            $artifact = $downloader->download($release['artifact']['url'], $release['artifact']['name'], $artifactHeaders);

            $checksumHeaders = array_merge($authHeaders, $release['checksum']['accept'] ? ['Accept' => $release['checksum']['accept']] : []);
            $checksum = $downloader->downloadText($release['checksum']['url'], $checksumHeaders);

            $update->forceFill(['artifact_path' => $artifact, 'status' => 'verifying'])->save();
            $actual = $verifier->verifyChecksum($artifact, $checksum);
            $verifier->assertTarSafe($artifact);
            $update->forceFill(['checksum' => $actual, 'status' => 'backing_up'])->save();
            $backupPath = $backup->create($update);
            $update->forceFill(['backup_path' => $backupPath, 'status' => 'installing'])->save();
            $installer->install($update, $artifact);
            $update->forceFill(['status' => 'smoke_testing'])->save();
            $smoke->run();
            $update->forceFill(['status' => 'completed', 'finished_at' => now()])->save();
        } catch (\Throwable $e) {
            $update->forceFill(['status' => 'failed', 'error' => $e->getMessage(), 'finished_at' => now()])->save();
            $update->appendLog('Update failed.', ['error' => $e->getMessage()]);
            throw $e;
        } finally {
            $lock->release();
        }
    }
}
