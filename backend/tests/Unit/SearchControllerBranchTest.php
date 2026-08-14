<?php

namespace Tests\Unit;

use App\Http\Controllers\Api\V1\Public\SearchController;
use Tests\TestCase;

class SearchControllerBranchTest extends TestCase
{
    public function test_branch_selection_falls_back_to_like_on_sqlite(): void
    {
        $this->assertFalse((new SearchController)->usesFulltextIndex());
    }

    public function test_branch_selection_uses_fulltext_on_mysql(): void
    {
        $this->assertTrue((new SearchController)->usesFulltextIndex('mysql'));
        $this->assertTrue((new SearchController)->usesFulltextIndex('mariadb'));
        $this->assertFalse((new SearchController)->usesFulltextIndex('pgsql'));
    }
}
