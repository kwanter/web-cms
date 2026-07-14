<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * The process-bound global flock on the control root's `locks/global.lock`.
 *
 * This is the filesystem-mutation authority for updater v2. It is the first
 * lock acquired in the fixed order (external flock -> v2 cache lock -> row
 * lock) and stays stable across directory renames because it lives under the
 * control root, which is never renamed with application or mutable data. A
 * holder that has begun the rename pair must finish or compensate while still
 * holding this lock; no other v2 path may mutate without it.
 */
final class ExternalFlock
{
    /** @var resource|null */
    private $handle = null;

    private readonly string $lockPath;

    private bool $owned = false;

    public function __construct(string $lockPath)
    {
        $this->lockPath = $lockPath;
    }

    /**
     * Acquire an exclusive lock. Non-blocking by default so concurrent
     * claimants fail fast; blocking acquisition polls until the timeout.
     *
     * @throws ControlPlaneException When the lock file cannot be opened.
     */
    public function acquire(bool $blocking = false, int $timeoutSeconds = 0): bool
    {
        if ($this->owned) {
            return true;
        }

        $directory = dirname($this->lockPath);

        if (! is_dir($directory)) {
            throw new ControlPlaneException('External lock directory is missing: '.$directory);
        }

        $handle = @fopen($this->lockPath, 'c+');

        if ($handle === false) {
            throw new ControlPlaneException('Unable to open external lock file: '.$this->lockPath);
        }

        if ($blocking) {
            $acquired = $this->acquireBlocking($handle, $timeoutSeconds);
        } else {
            $acquired = flock($handle, LOCK_EX | LOCK_NB);
        }

        if (! $acquired) {
            fclose($handle);

            return false;
        }

        /** @var resource $handle */
        $this->handle = $handle;
        $this->owned = true;

        return true;
    }

    public function release(): void
    {
        if ($this->handle !== null && $this->owned) {
            @flock($this->handle, LOCK_UN);
            fclose($this->handle);
        }

        $this->handle = null;
        $this->owned = false;
    }

    public function owned(): bool
    {
        return $this->owned;
    }

    public function lockPath(): string
    {
        return $this->lockPath;
    }

    /**
     * Run a closure while holding the lock, releasing it afterwards even on
     * failure. Returns the closure's result.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     *
     * @throws ControlPlaneException When the lock cannot be acquired.
     * @throws \Throwable When the callback throws (lock is still released).
     */
    public function with(callable $callback, bool $blocking = false, int $timeoutSeconds = 0): mixed
    {
        if (! $this->acquire($blocking, $timeoutSeconds)) {
            throw new ControlPlaneException('Unable to acquire external flock: '.$this->lockPath);
        }

        try {
            return $callback();
        } finally {
            $this->release();
        }
    }

    public function __destruct()
    {
        $this->release();
    }

    /**
     * @param  resource  $handle
     */
    private function acquireBlocking($handle, int $timeoutSeconds): bool
    {
        if (flock($handle, LOCK_EX | LOCK_NB)) {
            return true;
        }

        $deadline = hrtime(true) + ($timeoutSeconds * 1_000_000_000);

        while (hrtime(true) < $deadline) {
            usleep(100_000);

            if (flock($handle, LOCK_EX | LOCK_NB)) {
                return true;
            }
        }

        return false;
    }
}
