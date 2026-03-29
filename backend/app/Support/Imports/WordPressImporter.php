<?php

namespace App\Support\Imports;

use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\Menu;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class WordPressImporter
{
    public function import(string $sourcePath): ImportRun
    {
        $run = ImportRun::query()->create([
            'source_type' => 'wordpress',
            'source_path' => $sourcePath,
            'status' => 'running',
            'started_at' => now(),
        ]);

        try {
            $localPath = $this->resolveSource($sourcePath);
            $xml = simplexml_load_string(file_get_contents($localPath), options: LIBXML_NOCDATA);

            if (! $xml) {
                throw new \RuntimeException("Unable to parse WordPress XML from {$sourcePath}");
            }

            $items = collect($xml->xpath('//channel/item') ?: []);

            $authorId = User::query()->value('id');
            $imported = 0;
            $skipped = 0;

            $this->importAttachments($items, $run);

            foreach ($items as $item) {
                $wp = $item->children('wp', true);
                $content = $item->children('content', true);
                $excerpt = $item->children('excerpt', true);
                $postType = (string) $wp->post_type;

                if (! in_array($postType, ['post', 'page'], true)) {
                    continue;
                }

                $sourceId = (string) $wp->post_id;
                $slug = (string) ($wp->post_name ?: Str::slug((string) $item->title));
                $checksum = md5((string) $item->title.'|'.(string) $content->encoded);
                $mapping = ImportMapping::query()
                    ->where('source_type', "wordpress:{$postType}")
                    ->where('source_id', $sourceId)
                    ->where('entity_type', 'post')
                    ->first();

                if ($mapping?->checksum === $checksum && $mapping->entity_id) {
                    $skipped++;

                    continue;
                }

                $post = Post::query()->updateOrCreate(
                    ['slug' => $slug],
                    [
                        'title' => trim((string) $item->title),
                        'slug' => $slug,
                        'excerpt' => trim((string) $excerpt->encoded) ?: null,
                        'content' => trim((string) $content->encoded) ?: null,
                        'post_type' => $postType,
                        'type_category' => $postType === 'post' ? $this->mapPostCategory($item) : null,
                        'status' => $this->mapStatus((string) $wp->status),
                        'author_id' => $authorId,
                        'published_at' => $this->normalizeDate((string) $wp->post_date),
                    ]
                );

                $this->syncFeaturedImage($post, $item);
                $this->syncEmbeddedMedia($post, $item);

                ImportMapping::query()->updateOrCreate(
                    [
                        'source_type' => "wordpress:{$postType}",
                        'source_id' => $sourceId,
                        'entity_type' => 'post',
                    ],
                    [
                        'import_run_id' => $run->id,
                        'entity_id' => $post->id,
                        'checksum' => $checksum,
                        'meta_json' => ['slug' => $slug],
                    ]
                );

                $imported++;
            }

            $this->importMenus($items, $run);

            $run->update([
                'status' => 'success',
                'imported_count' => $imported,
                'skipped_count' => $skipped,
                'finished_at' => now(),
            ]);
        } catch (Throwable $exception) {
            $run->update([
                'status' => 'failed',
                'finished_at' => now(),
                'failed_count' => $run->failed_count + 1,
                'error_message' => $exception->getMessage(),
            ]);

            throw $exception;
        }

        return $run->fresh();
    }

    protected function resolveSource(string $sourcePath): string
    {
        if (Str::startsWith($sourcePath, ['http://', 'https://'])) {
            $response = Http::timeout(60)->get($sourcePath)->throw();
            $target = storage_path('app/imports/'.now()->format('YmdHis').'-wordpress.xml');
            File::ensureDirectoryExists(dirname($target));
            File::put($target, $response->body());

            return $target;
        }

        return $sourcePath;
    }

    protected function importAttachments(Collection $items, ImportRun $run): void
    {
        foreach ($items as $item) {
            $wp = $item->children('wp', true);

            if ((string) $wp->post_type !== 'attachment') {
                continue;
            }

            $attachmentUrl = trim((string) $wp->attachment_url);

            if ($attachmentUrl === '') {
                continue;
            }

            ImportMapping::query()->updateOrCreate(
                [
                    'source_type' => 'wordpress:attachment',
                    'source_id' => (string) $wp->post_id,
                    'entity_type' => 'attachment',
                ],
                [
                    'import_run_id' => $run->id,
                    'checksum' => md5($attachmentUrl),
                    'meta_json' => [
                        'title' => trim((string) $item->title),
                        'url' => $attachmentUrl,
                    ],
                ]
            );
        }
    }

    protected function importMenus(Collection $items, ImportRun $run): void
    {
        $menuItems = $items->filter(function ($item): bool {
            $wp = $item->children('wp', true);

            return (string) $wp->post_type === 'nav_menu_item';
        });

        $created = [];

        foreach ($menuItems as $item) {
            $wp = $item->children('wp', true);
            $meta = $this->postMeta($item);
            $sourceId = (string) $wp->post_id;
            $menu = Menu::query()->updateOrCreate(
                [
                    'label' => trim((string) $item->title),
                    'menu_location' => 'header',
                ],
                [
                    'label' => trim((string) $item->title),
                    'url' => $this->resolveMenuUrl($meta),
                    'target' => '_self',
                    'menu_location' => 'header',
                    'link_type' => $this->resolveMenuLinkType($meta),
                    'linked_post_id' => $this->resolveLinkedPostId($meta),
                    'sort_order' => (int) ((string) $wp->menu_order ?: 0),
                    'is_active' => true,
                ]
            );

            $created[$sourceId] = $menu;

            ImportMapping::query()->updateOrCreate(
                [
                    'source_type' => 'wordpress:nav_menu_item',
                    'source_id' => $sourceId,
                    'entity_type' => 'menu',
                ],
                [
                    'import_run_id' => $run->id,
                    'entity_id' => $menu->id,
                    'checksum' => md5((string) $item->title.'|'.$menu->url),
                    'meta_json' => $meta,
                ]
            );
        }

        foreach ($menuItems as $item) {
            $wp = $item->children('wp', true);
            $meta = $this->postMeta($item);
            $sourceId = (string) $wp->post_id;
            $parentSourceId = trim((string) ($meta['_menu_item_menu_item_parent'] ?? ''));

            if ($parentSourceId === '' || ! isset($created[$sourceId], $created[$parentSourceId])) {
                continue;
            }

            $created[$sourceId]->update([
                'parent_id' => $created[$parentSourceId]->id,
            ]);
        }
    }

    protected function syncFeaturedImage(Post $post, \SimpleXMLElement $item): void
    {
        $meta = $this->postMeta($item);
        $thumbnailId = (string) ($meta['_thumbnail_id'] ?? '');

        if ($thumbnailId === '') {
            return;
        }

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress:attachment')
            ->where('source_id', $thumbnailId)
            ->where('entity_type', 'attachment')
            ->first();

        $attachmentUrl = data_get($mapping?->meta_json, 'url');

        if (is_string($attachmentUrl) && $attachmentUrl !== '') {
            $post->updateQuietly([
                'featured_image_path' => $attachmentUrl,
            ]);
        }
    }

    protected function syncEmbeddedMedia(Post $post, \SimpleXMLElement $item): void
    {
        $wp = $item->children('wp', true);
        $attachmentUrl = trim((string) $wp->attachment_url);

        if ($attachmentUrl === '') {
            return;
        }

        PostMedia::query()->updateOrCreate(
            [
                'post_id' => $post->id,
                'file_path' => $attachmentUrl,
            ],
            [
                'media_type' => 'image',
                'title' => trim((string) $item->title) ?: $post->title,
                'disk' => 'public',
                'caption' => trim((string) $item->title) ?: null,
                'sort_order' => 0,
            ]
        );
    }

    /**
     * @return array<string, string>
     */
    protected function postMeta(\SimpleXMLElement $item): array
    {
        $meta = [];
        $wp = $item->children('wp', true);

        foreach ($wp->postmeta ?? [] as $postMeta) {
            $meta[(string) $postMeta->meta_key] = (string) $postMeta->meta_value;
        }

        return $meta;
    }

    protected function mapPostCategory(\SimpleXMLElement $item): string
    {
        foreach ($item->category ?? [] as $category) {
            $nicename = strtolower((string) $category->attributes()->nicename);

            if (in_array($nicename, ['berita', 'pengumuman', 'prestasi', 'maklumat', 'lelang', 'relaas'], true)) {
                return $nicename;
            }
        }

        return 'berita';
    }

    protected function mapStatus(string $status): string
    {
        return match (strtolower($status)) {
            'draft', 'pending' => 'draft',
            'future' => 'scheduled',
            default => 'published',
        };
    }

    protected function normalizeDate(?string $value): ?string
    {
        if (blank($value) || $value === '0000-00-00 00:00:00') {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateTimeString();
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * @param  array<string, string>  $meta
     */
    protected function resolveMenuUrl(array $meta): string
    {
        $type = $meta['_menu_item_type'] ?? 'custom';

        if ($type === 'custom') {
            return $meta['_menu_item_url'] ?? '/';
        }

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress:'.($meta['_menu_item_object'] ?? 'page'))
            ->where('source_id', (string) ($meta['_menu_item_object_id'] ?? ''))
            ->where('entity_type', 'post')
            ->first();

        $post = $mapping?->entity_id ? Post::query()->find($mapping->entity_id) : null;

        if (! $post) {
            return $meta['_menu_item_url'] ?? '/';
        }

        return $post->post_type === 'page' ? "/halaman/{$post->slug}" : "/berita/{$post->slug}";
    }

    /**
     * @param  array<string, string>  $meta
     */
    protected function resolveLinkedPostId(array $meta): ?int
    {
        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress:'.($meta['_menu_item_object'] ?? 'page'))
            ->where('source_id', (string) ($meta['_menu_item_object_id'] ?? ''))
            ->where('entity_type', 'post')
            ->first();

        return $mapping?->entity_id;
    }

    /**
     * @param  array<string, string>  $meta
     */
    protected function resolveMenuLinkType(array $meta): string
    {
        return ($meta['_menu_item_type'] ?? 'custom') === 'custom'
            ? 'external'
            : (($meta['_menu_item_object'] ?? 'page') === 'page' ? 'page' : 'post');
    }
}
