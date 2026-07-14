<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

final class InventoryDigest
{
    /**
     * @param  array<int, mixed>  $inventory
     */
    public function compute(string $root, array $inventory): string
    {
        $root = rtrim($root, '/');
        if (! is_dir($root) || is_link($root)) {
            throw new ControlPlaneException('Inventory digest root must be a non-symlink directory.');
        }

        $records = [];
        $accepted = [];
        foreach ($inventory as $entry) {
            $relative = $this->normalizeEntry($entry);
            $canonical = $this->canonicalEntry($entry);
            $this->assertNoOverlap($canonical, $accepted, $relative);
            $accepted[] = $canonical;
            $path = $root.'/'.$relative;
            $this->collect($root, $path, $relative, $records);
        }

        ksort($records, SORT_STRING);
        $stream = implode('', array_values($records));

        return hash('sha256', $stream);
    }

    private function normalizeEntry(mixed $entry): string
    {
        if (! is_string($entry) || $entry === '' || str_contains($entry, "\0") || str_contains($entry, '\\')) {
            throw new ControlPlaneException('Backend inventory contains an invalid path.');
        }

        $relative = rtrim($entry, '/');
        if ($relative === '' || str_starts_with($relative, '/')) {
            throw new ControlPlaneException('Backend inventory path must be relative.');
        }

        foreach (explode('/', $relative) as $segment) {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                throw new ControlPlaneException('Backend inventory contains an unsafe path.');
            }
        }

        return $relative;
    }

    /**
     * Canonical form for overlap comparison: trailing slash is stripped so
     * overlap detection is slash-agnostic. Ancestor/descendant relationships
     * are detected via prefix + '/' without relying on the manifest's
     * trailing slash convention.
     */
    private function canonicalEntry(mixed $entry): string
    {
        return rtrim((string) $entry, '/');
    }

    /**
     * Reject exact duplicates and ancestor/descendant overlaps without relying
     * on trailing slashes. Disjoint siblings that merely share a top-level
     * segment are permitted.
     *
     * @param  array<int, string>  $accepted
     */
    private function assertNoOverlap(string $canonical, array $accepted, string $relative): void
    {
        foreach ($accepted as $existing) {
            $same = $canonical === $existing;
            $newIsAncestor = str_starts_with($existing, $canonical.'/');
            $oldIsAncestor = str_starts_with($canonical, $existing.'/');
            if ($same || $newIsAncestor || $oldIsAncestor) {
                throw new ControlPlaneException(
                    'Backend inventory contains overlapping or duplicate entries: '.$relative,
                );
            }
        }
    }

    /** @param array<string, string> $records */
    private function collect(string $root, string $path, string $relative, array &$records): void
    {
        if (is_link($path)) {
            throw new ControlPlaneException('Backend inventory contains a symlink: '.$relative);
        }

        $stat = @lstat($path);
        if ($stat === false) {
            throw new ControlPlaneException('Backend inventory entry is missing: '.$relative);
        }

        $type = $stat['mode'] & 0170000;
        if ($type === 0100000) {
            $digest = @hash_file('sha256', $path);
            if (! is_string($digest)) {
                throw new ControlPlaneException('Unable to hash backend inventory file: '.$relative);
            }
            $records['F\0'.$relative] = "F\0{$relative}\0{$digest}\n";

            return;
        }

        if ($type !== 0040000) {
            throw new ControlPlaneException('Backend inventory contains an unsupported entry type: '.$relative);
        }

        $records['D\0'.$relative] = "D\0{$relative}/\n";
        $children = scandir($path);
        if ($children === false) {
            throw new ControlPlaneException('Unable to read backend inventory directory: '.$relative);
        }
        sort($children, SORT_STRING);
        foreach ($children as $child) {
            if ($child === '.' || $child === '..') {
                continue;
            }
            $childRelative = $relative.'/'.$child;
            $childPath = $path.'/'.$child;
            if (! str_starts_with($childPath, $root.'/')) {
                throw new ControlPlaneException('Backend inventory entry escaped the digest root.');
            }
            $this->collect($root, $childPath, $childRelative, $records);
        }
    }
}
