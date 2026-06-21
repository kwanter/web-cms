<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\RunSystemUpdate;
use App\Models\SystemUpdate;
use App\Services\Updater\GitHubReleaseClient;
use App\Services\Updater\RollbackManager;
use App\Services\Updater\UpdaterException;
use App\Services\Updater\VersionChecker;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class SystemUpdateController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'current_version' => config('updater.current_version'),
            'enabled' => (bool) config('updater.enabled'),
            'driver' => config('updater.driver'),
            'frontend_restart_command_configured' => trim((string) config('updater.node_restart_command')) !== '',
            'auto_check' => Cache::get('updater:auto-check'),
            'data' => SystemUpdate::query()->latest()->limit(25)->get(),
        ]);
    }

    public function check(GitHubReleaseClient $github, VersionChecker $versions): JsonResponse
    {
        try {
            $release = $github->latest();
        } catch (UpdaterException $exception) {
            Log::warning('System update check failed', [
                'error' => $exception->getMessage(),
            ]);

            return response()->json([
                'message' => $exception->getMessage(),
            ], 502);
        }

        return response()->json([
            'current_version' => $versions->current(),
            'latest' => $release,
            'update_available' => $versions->isNewer($release['version']),
        ]);
    }

    public function install(Request $request): JsonResponse
    {
        abort_unless((bool) config('updater.enabled'), 403, 'Updater disabled.');
        $update = SystemUpdate::create([
            'version' => $request->string('version')->toString() ?: null,
            'from_version' => config('updater.current_version'),
            'status' => 'queued',
            'channel' => config('updater.channel'),
            'started_by' => $request->user()?->id,
            'started_at' => now(),
        ]);
        RunSystemUpdate::dispatch($update->id);

        return response()->json(['message' => 'Update queued.', 'data' => $update], 202);
    }

    public function show(SystemUpdate $systemUpdate): JsonResponse
    {
        return response()->json(['data' => $systemUpdate]);
    }

    public function rollback(Request $request, RollbackManager $rollback): JsonResponse
    {
        abort_unless((bool) config('updater.enabled'), 403, 'Updater disabled.');
        $rollback->rollback($request->string('version')->toString() ?: null);
        $row = SystemUpdate::create([
            'version' => $request->string('version')->toString() ?: null,
            'from_version' => config('updater.current_version'),
            'status' => 'rolled_back',
            'channel' => config('updater.channel'),
            'started_by' => $request->user()?->id,
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        return response()->json(['message' => 'Rollback completed.', 'data' => $row]);
    }
}
