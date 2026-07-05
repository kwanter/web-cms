<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\ImportWordPressMedia;
use App\Models\ImportRun;
use App\Support\Imports\WordPressRestImporter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class WordPressImportController extends Controller
{
    public function __construct(
        protected WordPressRestImporter $importer,
    ) {}

    public function status(): JsonResponse
    {
        $latest = ImportRun::query()
            ->where('source_type', 'wordpress-rest')
            ->latest('started_at')
            ->latest('id')
            ->first();

        $history = ImportRun::query()
            ->where('source_type', 'wordpress-rest')
            ->latest('started_at')
            ->latest('id')
            ->limit(10)
            ->get();

        return response()->json([
            'default_base_url' => 'https://www.pn-tanahgrogot.go.id',
            'latest' => $latest,
            'data' => $history,
        ]);
    }

    public function analyze(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'base_url' => ['required', 'url', 'max:255'],
        ]);
        $this->validateImportBaseUrl($validated['base_url']);

        $analysis = $this->importer->analyze($validated['base_url']);

        return response()->json([
            'base_url' => $analysis['base_url'],
            'posts_count' => $analysis['total_posts'],
            'pages_count' => $analysis['total_pages'] ?? 0,
            'media_count' => $analysis['total_media'],
            'categories' => collect($analysis['categories'])->map(fn (array $cat): array => [
                'id' => $cat['id'],
                'slug' => $cat['slug'],
                'name' => $cat['name'],
                'count' => $cat['count'] ?? 0,
            ])->all(),
            'tags' => collect($analysis['tags'] ?? [])->map(fn (array $tag): array => [
                'id' => $tag['id'],
                'slug' => $tag['slug'],
                'name' => $tag['name'],
                'count' => $tag['count'] ?? 0,
            ])->all(),
            'sample_posts' => collect($analysis['sample_posts'])->map(fn (array $post): array => [
                'id' => $post['id'],
                'title' => $post['title'] ?? '',
                'slug' => $post['slug'] ?? '',
                'categories' => $post['categories'] ?? [],
                'tags' => $post['tags'] ?? [],
            ])->all(),
            'sample_pages' => collect($analysis['sample_pages'] ?? [])->map(fn (array $page): array => [
                'id' => $page['id'],
                'title' => $page['title'] ?? '',
                'slug' => $page['slug'] ?? '',
                'parent' => $page['parent'] ?? 0,
                'has_featured_media' => $page['has_featured_media'] ?? false,
                'embedded_media_count' => $page['embedded_media_count'] ?? 0,
            ])->all(),
            'warnings' => [],
        ]);
    }

    public function dryRun(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'base_url' => ['required', 'url', 'max:255'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
            'no_media' => ['nullable', 'boolean'],
            'with_pages' => ['nullable', 'boolean'],
            'only_type' => ['nullable', 'in:post,page'],
        ]);
        $this->validateImportBaseUrl($validated['base_url']);

        $run = $this->importer->import($validated['base_url'], [
            'dry_run' => true,
            'limit' => $validated['limit'] ?? null,
            'no_media' => $validated['no_media'] ?? false,
            'with_pages' => $validated['with_pages'] ?? false,
            'only_type' => $validated['only_type'] ?? '',
        ]);

        return response()->json([
            'data' => $run,
        ]);
    }

    public function import(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'base_url' => ['required', 'url', 'max:255'],
            'limit' => ['required', 'integer', 'min:1', 'max:20'],
            'force' => ['nullable', 'boolean'],
            'no_media' => ['nullable', 'boolean'],
            'with_pages' => ['nullable', 'boolean'],
            'only_type' => ['nullable', 'in:post,page'],
        ]);
        $this->validateImportBaseUrl($validated['base_url']);

        if (! (bool) ($validated['no_media'] ?? false)) {
            throw ValidationException::withMessages([
                'no_media' => 'Import batch dari browser sementara wajib tanpa media. Gunakan Dry Run/Tanpa media, atau jalankan import media via CLI/queue setelah cPanel queue dikonfirmasi.',
            ]);
        }

        $run = $this->importer->import($validated['base_url'], [
            'dry_run' => false,
            'limit' => $validated['limit'],
            'force' => $validated['force'] ?? false,
            'no_media' => true,
            'with_pages' => $validated['with_pages'] ?? false,
            'only_type' => $validated['only_type'] ?? '',
            'sleep_ms' => 0,
        ]);

        return response()->json([
            'data' => $run,
            'message' => 'Import completed.',
        ]);
    }

    public function show(ImportRun $importRun): JsonResponse
    {
        abort_unless($importRun->source_type === 'wordpress-rest', 404);

        return response()->json([
            'data' => $importRun,
            'mapping_count' => $importRun->mappings()->count(),
        ]);
    }

    public function importMedia(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'base_url' => ['required', 'url', 'max:255'],
            'page' => ['nullable', 'integer', 'min:1'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:500'],
            'force' => ['nullable', 'boolean'],
            'only_type' => ['nullable', 'in:post'],
            'with_pages' => ['nullable', 'boolean'],
        ]);
        $this->validateImportBaseUrl($validated['base_url']);

        if ((bool) ($validated['with_pages'] ?? false)) {
            throw ValidationException::withMessages([
                'with_pages' => 'Import media via queue dibatasi untuk WordPress post pada fase ini.',
            ]);
        }

        if (Cache::has('wordpress-media-import')) {
            throw ValidationException::withMessages([
                'base_url' => 'Import media lain sedang berjalan. Tunggu hingga selesai atau cek status.',
            ]);
        }

        ImportWordPressMedia::dispatch(
            $validated['base_url'],
            (int) ($validated['page'] ?? 1),
            $validated['limit'] ?? null,
            (bool) ($validated['force'] ?? false),
            'post',
            false,
        );

        return response()->json([
            'message' => 'Import media dikirim ke queue. Jalankan queue worker (php artisan queue:work --queue=imports) untuk memproses.',
            'queue' => 'imports',
            'base_url' => $validated['base_url'],
            'page' => (int) ($validated['page'] ?? 1),
            'limit' => $validated['limit'] ?? null,
            'only_type' => 'post',
            'with_pages' => false,
            'force' => (bool) ($validated['force'] ?? false),
        ], 202);
    }

    protected function validateImportBaseUrl(string $baseUrl): void
    {
        $parts = parse_url($baseUrl);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));

        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            throw ValidationException::withMessages(['base_url' => 'URL sumber WordPress tidak valid.']);
        }

        if ($host === 'localhost' || Str::endsWith($host, ['.localhost', '.local'])) {
            throw ValidationException::withMessages(['base_url' => 'URL sumber WordPress tidak boleh mengarah ke host lokal/internal.']);
        }

        $addresses = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : gethostbynamel($host);

        foreach ($addresses ?: [] as $address) {
            if (! filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                throw ValidationException::withMessages(['base_url' => 'URL sumber WordPress tidak boleh mengarah ke alamat privat/internal.']);
            }
        }
    }
}
