<?php

namespace Tests;

use Database\Seeders\DefaultSettingsSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Existing feature tests exercise the CMS SPA unless they explicitly
     * remove or override the browser Origin header.
     *
     * @var array<string, string>
     */
    protected $defaultHeaders = [
        'Origin' => 'https://admin.pn-tanahgrogot.go.id',
    ];

    /**
     * Default site settings were previously provided by seed-carrying
     * migrations; now they come from DefaultSettingsSeeder (A2). Seed after
     * every migrate:fresh so tests see the same defaults. The pengantar-ketua
     * page is created only where DatabaseSeeder runs (PublicApiTest) so
     * exact-count tests keep their baseline.
     */
    protected $seed = true;

    protected $seeder = DefaultSettingsSeeder::class;
}
