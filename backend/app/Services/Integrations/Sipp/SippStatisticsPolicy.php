<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

use RuntimeException;

final class SippStatisticsPolicy
{
    /** @param list<int> $ids */
    public static function matchesPublishedIds(array $ids): bool
    {
        [$published] = self::approvedIds();
        sort($ids, SORT_NUMERIC);

        return $ids === $published;
    }

    /** @param list<int> $publishedIds
     * @param  list<int>  $suppressedIds
     */
    public static function matchesSourceIds(array $publishedIds, array $suppressedIds): bool
    {
        [$published, $suppressed] = self::approvedIds();
        sort($publishedIds, SORT_NUMERIC);
        sort($suppressedIds, SORT_NUMERIC);

        return $publishedIds === $published && $suppressedIds === $suppressed;
    }

    /** @return array{list<int>, list<int>} */
    private static function approvedIds(): array
    {
        $published = config('sipp_statistics.published_ids');
        $suppressed = config('sipp_statistics.suppressed_ids');

        if (
            ! self::validIds($published, false) || ! self::validIds($suppressed, true)
            || array_intersect($published, $suppressed) !== []
        ) {
            throw new RuntimeException('SIPP statistics ID manifest is invalid.');
        }

        sort($published, SORT_NUMERIC);
        sort($suppressed, SORT_NUMERIC);

        return [$published, $suppressed];
    }

    private static function validIds(mixed $ids, bool $allowEmpty): bool
    {
        if (! is_array($ids) || ! array_is_list($ids) || (! $allowEmpty && $ids === [])) {
            return false;
        }

        foreach ($ids as $id) {
            if (! is_int($id) || $id < 1) {
                return false;
            }
        }

        return count($ids) === count(array_unique($ids));
    }
}
