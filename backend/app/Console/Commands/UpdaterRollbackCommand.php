<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use WebCms\Updater\RollbackManager;

class UpdaterRollbackCommand extends Command
{
    protected $signature = 'updater:rollback {version?}';

    protected $description = 'Rollback Web CMS to previous release';

    public function handle(RollbackManager $rollback): int
    {
        $rollback->rollback($this->argument('version'));
        $this->info('Rollback completed.');

        return self::SUCCESS;
    }
}
