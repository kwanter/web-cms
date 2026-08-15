<?php

namespace Tests\Feature\Updater;

use Tests\TestCase;

class CpanelInstallerNoStorageLinkTest extends TestCase
{
    public function test_release_installer_never_invokes_storage_link_command(): void
    {
        // The cPanel design uses PUBLIC_DISK_ROOT to serve media from a real
        // directory inside the document root — symlinks are unsupported on
        // the target host and would point at the wrong place on hosts that
        // allow them. Neither the cPanel branch NOR the VPS branch may invoke
        // the storage:link artisan command.
        //
        // We match the invocation form (the command passed to Process::run),
        // not bare mentions in comments. The invocation always appears as a
        // quoted artisan argument: 'storage:link' or "storage:link".
        $source = (string) file_get_contents(dirname(base_path()).'/packages/updater/src/ReleaseInstaller.php');
        $this->assertDoesNotMatchRegularExpression(
            "/['\"]storage:link['\"]/",
            $source,
            'ReleaseInstaller must not invoke storage:link — design uses PUBLIC_DISK_ROOT',
        );
    }
}
