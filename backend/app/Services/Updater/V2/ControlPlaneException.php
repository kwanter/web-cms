<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Services\Updater\UpdaterException;

/**
 * Raised by updater-v2 control-plane primitives when a layout, path, lock,
 * token, journal, identity, lease, deadline, or legacy-interop invariant fails.
 *
 * All control-plane failures fail closed: the caller must treat this exception
 * as "abort before any filesystem mutation" and surface a non-sensitive error.
 */
class ControlPlaneException extends UpdaterException {}
