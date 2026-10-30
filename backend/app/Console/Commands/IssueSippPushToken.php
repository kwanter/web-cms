<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\User;
use App\Support\AuthOriginConfig;
use App\Support\SippPushToken;
use Illuminate\Console\Command;

/**
 * Run ON PRODUCTION: issues the Sanctum token that an office-LAN machine
 * uses for `sipp:push`. The plaintext token is printed exactly once.
 */
class IssueSippPushToken extends Command
{
    protected $signature = 'sipp:push-token
        {nip : NIP of the admin_it user the token belongs to}
        {--name=office-sync : Token label, for humans}';

    protected $description = 'Issue a Sanctum token for the office-LAN `sipp:push` command.';

    public function handle(): int
    {
        $user = User::query()->where('nip', (string) $this->argument('nip'))->first();

        if (! $user) {
            $this->error('Pengguna dengan NIP tersebut tidak ditemukan.');

            return self::FAILURE;
        }

        if (! $user->is_active || ! $user->isAdminIt()) {
            $this->error('Token sipp:push hanya untuk pengguna admin_it yang aktif.');

            return self::FAILURE;
        }

        try {
            $target = AuthOriginConfig::cmsApiUrl();
        } catch (\InvalidArgumentException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $token = $user->createToken((string) $this->option('name'), SippPushToken::abilities());

        $this->info('Token dibuat. Salin sekarang — tidak dapat ditampilkan lagi:');
        $this->line($token->plainTextToken);
        $this->newLine();
        $this->line('Pakai di mesin jaringan kantor:');
        $this->line('  php artisan sipp:push --target='.$target.' --token=<token>');

        return self::SUCCESS;
    }
}
