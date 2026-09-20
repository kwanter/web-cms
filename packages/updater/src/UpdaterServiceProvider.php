<?php

declare(strict_types=1);

namespace WebCms\Updater;

use Illuminate\Support\ServiceProvider;
use WebCms\Updater\Contracts\OperatorResolver;
use WebCms\Updater\Contracts\RequestSigner;
use WebCms\Updater\Contracts\SystemUpdateRepository;

/**
 * Registers fail-fast defaults for the updater's contract ports.
 *
 * The package cannot persist updates, resolve an operator, or sign requests on
 * its own — the host application binds real implementations. These defaults
 * throw on resolution so a host that forgets a binding fails loudly at first
 * use instead of silently misbehaving.
 */
final class UpdaterServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(SystemUpdateRepository::class, static fn (): never => throw new UpdaterException(
            'bind a SystemUpdateRepository implementation in the host application',
        ));

        $this->app->bind(OperatorResolver::class, static fn (): never => throw new UpdaterException(
            'bind a OperatorResolver implementation in the host application',
        ));

        $this->app->bind(RequestSigner::class, static fn (): never => throw new UpdaterException(
            'bind a RequestSigner implementation in the host application',
        ));
    }
}
