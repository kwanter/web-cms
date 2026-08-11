<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\PathValidator;
use Illuminate\Support\Carbon;

/**
 * Immutable snapshot of the mutation-window context handed to stateless phase
 * collaborators by the FrontendOperationService coordinator.
 *
 * Phase services MUST NOT acquire or release locks and MUST NOT write these
 * fields. The coordinator is the only writer; it rebuilds the value object
 * when the firstRenameSucceeded flag flips. Lock handles deliberately never
 * appear here — a phase that needs a lock is a design violation.
 */
final class MutationWindow
{
    public function __construct(
        public readonly string $operationId,
        public readonly ?Carbon $startedAt,
        public readonly int $deadlineSeconds,
        public readonly bool $firstRenameSucceeded,
        public readonly LayoutMap $layout,
        public readonly Journal $journal,
        public readonly DirectoryIdentity $identities,
        public readonly FrontendStageValidator $validator,
        public readonly PathValidator $paths,
    ) {}

    public function withFirstRenameSucceeded(): self
    {
        return new self(
            $this->operationId,
            $this->startedAt,
            $this->deadlineSeconds,
            true,
            $this->layout,
            $this->journal,
            $this->identities,
            $this->validator,
            $this->paths,
        );
    }
}
