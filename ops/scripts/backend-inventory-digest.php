<?php

declare(strict_types=1);

use App\Services\Updater\V2\InventoryDigest;

if ($argc !== 3) {
    fwrite(STDERR, "Usage: php backend-inventory-digest.php <backend-root> <inventory-json>\n");
    exit(2);
}

$projectRoot = dirname(__DIR__, 2);
require $projectRoot.'/backend/vendor/autoload.php';

$inventoryJson = file_get_contents($argv[2]);
$inventory = is_string($inventoryJson)
    ? json_decode($inventoryJson, true, flags: JSON_THROW_ON_ERROR)
    : null;
if (! is_array($inventory) || ! array_is_list($inventory)) {
    throw new RuntimeException('Inventory JSON must be a list.');
}

echo (new InventoryDigest)->compute($argv[1], $inventory), PHP_EOL;
