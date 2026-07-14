<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Models\SystemUpdate;
use App\Models\User;
use App\Services\Updater\UpdaterException;

/**
 * Raised by updater-v2 control-plane primitives when a layout, path, lock,
 * token, journal, identity, lease, deadline, or legacy-interop invariant fails.
 *
 * All control-plane failures fail closed: the caller must treat this exception
 * as "abort before any filesystem mutation" and surface a non-sensitive error.
 */
class ControlPlaneException extends UpdaterException
{
    /** @var array{rate_key: string, invalidation: ?array{update: SystemUpdate, action: string, reason: string, operator: User}}|null */
    private ?array $rejectionContext = null;

    /**
     * @param  ?array{update: SystemUpdate, action: string, reason: string, operator: User}  $invalidation
     */
    public function __construct(
        string $message = "",
        int $code = 0,
        ?\Throwable $previous = null,
        ?string $rateKey = null,
        ?array $invalidation = null
    ) {
        parent::__construct($message, $code, $previous);

        if ($rateKey !== null) {
            $this->rejectionContext = [
                'rate_key' => $rateKey,
                'invalidation' => $invalidation,
            ];
        }
    }

    /**
     * @return array{rate_key: string, invalidation: ?array{update: SystemUpdate, action: string, reason: string, operator: User}}|null
     */
    public function rejectionContext(): ?array
    {
        return $this->rejectionContext;
    }
}
