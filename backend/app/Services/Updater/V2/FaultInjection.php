<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Test-only fault injection hooks for rename/journal crash windows.
 *
 * Production never arms these. Arbitrary filesystem rename is NOT public —
 * only the facade performs renames via its private atomicRename(). Hooks
 * fire once then clear so retries can proceed.
 */
final class FaultInjection
{
    /** @var array<string, \Throwable|true> */
    private static array $hooks = [];

    /** @var array<string, \Throwable|true> Persistent hooks that do NOT clear after firing. */
    private static array $persistentHooks = [];

    /** @var array<string, true> */
    private static array $armedObservations = [];

    /** @var array<string, \Closure(): void> One-shot test-only actions. */
    private static array $actions = [];

    /** @var array<string, mixed> */
    private static array $observations = [];

    private static int $renameCount = 0;

    private static int $journalAppendCount = 0;

    public static function reset(): void
    {
        self::$hooks = [];
        self::$persistentHooks = [];
        self::$armedObservations = [];
        self::$actions = [];
        self::$observations = [];
        self::$renameCount = 0;
        self::$journalAppendCount = 0;
    }

    /**
     * Arm a one-shot fault. Value true throws a generic ControlPlaneException;
     * pass a Throwable to rethrow that instance. Testing environment only.
     */
    public static function arm(string $hook, \Throwable|true $fault = true): void
    {
        if (! app()->environment('testing')) {
            throw new ControlPlaneException('FaultInjection is only available in the testing environment.');
        }

        self::$hooks[$hook] = $fault;
    }

    /**
     * Arm a persistent fault that fires on EVERY call (not one-shot).
     * Used to prove fallback channels when a subsystem is permanently broken.
     */
    public static function armPersistent(string $hook, \Throwable|true $fault = true): void
    {
        if (! app()->environment('testing')) {
            throw new ControlPlaneException('FaultInjection is only available in the testing environment.');
        }

        self::$persistentHooks[$hook] = $fault;
    }

    public static function maybeThrow(string $hook): void
    {
        // Persistent hooks fire every time and never clear.
        if (isset(self::$persistentHooks[$hook])) {
            $fault = self::$persistentHooks[$hook];

            throw $fault instanceof \Throwable
                ? $fault
                : new ControlPlaneException('Injected fault at '.$hook);
        }

        if (! isset(self::$hooks[$hook])) {
            return;
        }

        $fault = self::$hooks[$hook];
        unset(self::$hooks[$hook]);

        if ($fault instanceof \Throwable) {
            throw $fault;
        }

        throw new ControlPlaneException('Injected fault at '.$hook);
    }

    public static function recordRename(): void
    {
        self::$renameCount++;
    }

    public static function renameCount(): int
    {
        return self::$renameCount;
    }

    public static function recordJournalAppend(): void
    {
        self::$journalAppendCount++;
    }

    public static function journalAppendCount(): int
    {
        return self::$journalAppendCount;
    }

    /**
     * Arm a non-throwing observation point. When armed, the next observe()
     * call at the matching hook records the callback's return value for the
     * test to read. No-op outside the testing environment.
     */
    public static function armObservation(string $hook): void
    {
        if (! app()->environment('testing')) {
            throw new ControlPlaneException('FaultInjection is only available in the testing environment.');
        }

        self::$armedObservations[$hook] = true;
    }

    /**
     * Record an observation at a hook point. The callback runs ONLY when armed
     * in testing; otherwise this is a no-op (the closure is never invoked).
     *
     * @param  \Closure(): mixed  $callback
     */
    public static function observe(string $hook, \Closure $callback): void
    {
        if (! isset(self::$armedObservations[$hook])) {
            return;
        }

        self::$observations[$hook] = $callback();
    }

    /**
     * Read back an observation recorded by observe(). Returns null if the hook
     * was never armed or never fired.
     */
    public static function observation(string $hook): mixed
    {
        return self::$observations[$hook] ?? null;
    }

    /**
     * Arm a one-shot non-throwing test action at a fault boundary. Production
     * cannot arm this; runAction is a no-op unless testing armed the hook.
     *
     * @param  \Closure(): void  $action
     */
    public static function armAction(string $hook, \Closure $action): void
    {
        if (! app()->environment('testing')) {
            throw new ControlPlaneException('FaultInjection is only available in the testing environment.');
        }

        self::$actions[$hook] = $action;
    }

    public static function runAction(string $hook): void
    {
        if (! isset(self::$actions[$hook])) {
            return;
        }

        $action = self::$actions[$hook];
        unset(self::$actions[$hook]);
        $action();
    }
}
