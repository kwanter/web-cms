<?php

namespace App\Support\Imports\WordPress;

use App\Support\Net\SafeOutboundUrl;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Shared mutable state and pure utilities for a single WordPress REST import
 * run. Sub-importers (post, media) receive this context and read/write its
 * properties, so cross-cutting state (sourceHost, category map, memo caches)
 * flows without tight coupling between siblings.
 */
class WordPressImportContext
{
    /**
     * Canonical-source host for the active import (parsed from the base URL).
     * ponytail: ticket spec names the prod host literally; we derive from base
     * URL so the same filter works in tests and prod.
     */
    public ?string $sourceHost = null;

    /** @var array<int, string> */
    public array $categoryMap = [];

    /** @var array<int, string> */
    public array $tagMap = [];

    /** @var array<string, string> */
    public array $downloadedUrlMap = [];

    /** @var array<string, array> per-request memo keyed by effective canonical URL */
    public array $resolvedMediaMemo = [];

    /** @var array<int, array> buffered canonical-vs-legacy conflict warnings */
    public array $conflictWarnings = [];

    // ── HTTP ──────────────────────────────────────────────────────────────

    public function normalizeBaseUrl(string $baseUrl): string
    {
        return rtrim($baseUrl, '/');
    }

    public function http(): PendingRequest
    {
        // Redirects disabled: every fetch fails closed on 3xx so a hostile
        // redirect target is never followed (AUD-04).
        return Http::timeout(60)
            ->retry(2, 250)
            ->acceptJson()
            ->withOptions(['allow_redirects' => false])
            ->withUserAgent('PN-Tanah-Grogot-CMS-Importer/1.0');
    }

    // ── URL utilities ────────────────────────────────────────────────────

    public function normalizeSourceUrl(string $url): string
    {
        $components = parse_url($url);
        if (! is_array($components)) {
            return $url;
        }

        $host = strtolower((string) ($components['host'] ?? ''));
        if ($host !== '') {
            $components['host'] = $host;
        }

        if ($this->sourceHost !== null && $host === strtolower($this->sourceHost)) {
            $scheme = strtolower((string) ($components['scheme'] ?? ''));
            if (in_array($scheme, ['http', 'https'], true)) {
                $components['scheme'] = 'https';
            }
        }

        return $this->buildUrl($components);
    }

    /** @param array<string, mixed> $components */
    public function buildUrl(array $components): string
    {
        $scheme = $components['scheme'] ?? 'https';
        $host = $components['host'] ?? '';
        $port = isset($components['port']) ? ':'.$components['port'] : '';
        $path = $components['path'] ?? '';
        $query = isset($components['query']) ? '?'.$components['query'] : '';
        $fragment = isset($components['fragment']) ? '#'.$components['fragment'] : '';

        return "{$scheme}://{$host}{$port}{$path}{$query}{$fragment}";
    }

    public function legacyNormalizedUrl(string $url): string
    {
        // Pre-canonicalization importer keyed the exact fetched URL. Older
        // downloads used the raw URL as-is. Keep this as identity.
        return $url;
    }

    public function targetPathForUrl(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH) ?: '';
        $path = urldecode($path);

        if (preg_match('#/wp-content/uploads/(\d{4})/(\d{2})/([^/]+)$#', $path, $matches)) {
            return "imports/wordpress/{$matches[1]}/{$matches[2]}/".$this->safeFilename($matches[3]);
        }

        return 'imports/wordpress/undated/'.$this->safeFilename(basename($path) ?: sha1($url));
    }

    public function safeFilename(string $filename): string
    {
        $extension = pathinfo($filename, PATHINFO_EXTENSION);
        $name = pathinfo($filename, PATHINFO_FILENAME);
        $safe = Str::slug($name) ?: sha1($filename);

        return $extension ? "{$safe}.{$extension}" : $safe;
    }

    // ── Security ──────────────────────────────────────────────────────────

    /**
     * AUD-23: re-validate any media URL that is not on the already-validated
     * source host (CDNs, alternate origins). Same-host URLs inherit the
     * import-start validation of base_url. Returns SSRF-safe fetch options
     * with DNS pinned to prevent rebinding (AUD-39).
     *
     * @return array<string, mixed>
     */
    public function assertSafeMediaUrl(string $url): array
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        if ($host !== '' && $host === (string) $this->sourceHost) {
            // Same-host media may redirect (typical http->https canonical).
            // Follow redirects but re-validate every hop so a hostile
            // redirect cannot land on an internal/private address.
            return [
                'allow_redirects' => [
                    'on_redirect' => static function ($request, $response, $uri): void {
                        SafeOutboundUrl::validate((string) $uri);
                    },
                ],
            ];
        }

        return SafeOutboundUrl::fetchOptions($url);
    }

    public function extractImageMime(string $contentType, ?string $body = null): ?string
    {
        $headerMime = strtolower(trim(Str::before($contentType, ';')));

        // AUD-17: never trust the remote Content-Type header alone — sniff the
        // actual file content. Only true image/* magic bytes are accepted.
        if ($body !== null) {
            $sniffed = (new \finfo(FILEINFO_MIME_TYPE))->buffer($body);
            if (! is_string($sniffed) || ! str_starts_with($sniffed, 'image/')) {
                return null;
            }
        }

        return str_starts_with($headerMime, 'image/') ? $headerMime : null;
    }

    public function isDeclaredImageMime(string $mime): bool
    {
        return str_starts_with(strtolower(trim($mime)), 'image/');
    }

    /**
     * AUD-17: reject stored paths whose extension could execute or be
     * interpreted as markup when served from the public disk.
     */
    public function isSafeStoredExtension(string $storagePath): bool
    {
        $extension = strtolower(pathinfo($storagePath, PATHINFO_EXTENSION));

        return ! in_array($extension, [
            'php', 'phtml', 'php3', 'php4', 'php5', 'phar', 'pht',
            'html', 'htm', 'xhtml', 'shtml', 'svg', 'svgz', 'js', 'jsp', 'asp', 'aspx', 'cgi', 'pl', 'sh',
        ], true);
    }

    // ── HTML DOM utilities ───────────────────────────────────────────────

    public function loadHtmlDocument(string $html): \DOMDocument
    {
        $dom = new \DOMDocument;
        libxml_use_internal_errors(true);
        $dom->loadHTML('<?xml encoding="UTF-8"?>'.$html, LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();

        return $dom;
    }

    public function serializeDocument(\DOMDocument $dom, string $original): string
    {
        $html = $dom->saveHTML($dom->documentElement);
        if ($html === false) {
            return $original;
        }

        $html = preg_replace('/^<!DOCTYPE[^>]*>\s*/i', '', $html);
        $html = preg_replace('#^<html><body>#i', '', (string) $html) ?? $html;
        $html = preg_replace('#</body></html>$#i', '', $html) ?? $html;

        return trim($html);
    }

    public function looksLikeUploadUrl(string $url): bool
    {
        return stripos($url, '/wp-content/uploads/') !== false;
    }

    /**
     * Classify a URL's scope relative to the active import's source host.
     * Returns 'upload' (in-scope image candidate), 'external', or 'non_upload'.
     */
    public function classifyUrlScope(string $url): string
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        $path = (string) parse_url($url, PHP_URL_PATH);

        if ($scheme !== '' && ! in_array($scheme, ['http', 'https'], true)) {
            return 'external';
        }

        $sourceHost = $this->sourceHost ?? '';
        if ($host === '' || strtolower($sourceHost) === '' || $host !== strtolower($sourceHost)) {
            return 'external';
        }

        if (! str_starts_with($path, '/wp-content/uploads/')) {
            return 'non_upload';
        }

        return 'upload';
    }

    // ── Ref builder ──────────────────────────────────────────────────────

    /** @return array{original_url: string, normalized_url: ?string, canonical_url: ?string, storage_path: ?string, media_file_id: ?int, mime_type: ?string, disposition: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>} */
    public function baseRef(string $originalUrl, ?string $canonicalUrl, ?string $storagePath, string $disposition, ?int $mediaFileId = null, ?string $mimeType = null, ?string $normalizedUrl = null, array $srcsetDescriptors = [], array $srcsetWidths = []): array
    {
        return [
            'original_url' => $originalUrl,
            'normalized_url' => $normalizedUrl ?? $this->normalizeSourceUrl(strtok($originalUrl, '?#') ?: $originalUrl),
            'canonical_url' => $canonicalUrl,
            'storage_path' => $storagePath,
            'media_file_id' => $mediaFileId,
            'mime_type' => $mimeType,
            'disposition' => $disposition,
            'srcset_descriptors' => array_values(array_unique($srcsetDescriptors)),
            'srcset_widths' => array_values(array_unique($srcsetWidths)),
        ];
    }

    /** @param array{attribute_url: string, fetch_url: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>} $candidate */
    public function withCandidateMetadata(array $ref, array $candidate): array
    {
        $ref['original_url'] = $candidate['attribute_url'];
        $ref['normalized_url'] = $candidate['fetch_url'];
        $ref['srcset_descriptors'] = array_values(array_unique($candidate['srcset_descriptors']));
        $ref['srcset_widths'] = array_values(array_unique($candidate['srcset_widths']));

        return $ref;
    }

    // ── Upload URL extraction ────────────────────────────────────────────

    /** @return array<int, string> */
    public function extractUploadUrls(string $html): array
    {
        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        return collect($matches[0] ?? [])
            ->map(fn (string $url): string => html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8'))
            ->map(fn (string $url): string => strtok($url, '?#') ?: $url)
            ->unique()
            ->values()
            ->all();
    }

    /** @return array<int, string> */
    public function extractInScopeUploadUrls(string $html): array
    {
        if ($this->sourceHost === null) {
            return [];
        }

        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        return collect($matches[0] ?? [])
            ->map(fn (string $url): string => html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8'))
            ->map(fn (string $url): string => strtok($url, '?#') ?: $url)
            ->filter(fn (string $url): bool => $this->classifyUrlScope($url) === 'upload')
            ->unique()
            ->values()
            ->all();
    }

    // ── Featured media ───────────────────────────────────────────────────

    public function featuredMediaUrl(array $post): ?string
    {
        $media = data_get($post, '_embedded.wp:featuredmedia.0');

        if (! is_array($media)) {
            return null;
        }

        return data_get($media, 'media_details.sizes.full.source_url')
            ?: data_get($media, 'source_url');
    }

    // ── Misc utilities ───────────────────────────────────────────────────

    public function normalizeDate(string $value): ?string
    {
        if ($value === '' || $value === '0000-00-00 00:00:00') {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateTimeString();
        } catch (\Throwable) {
            return null;
        }
    }

    // ── Canonicalization ─────────────────────────────────────────────────

    /** Strip well-known responsive suffixes: numeric -WIDTHxHEIGHT and -scaled. */
    public function canonicalizeUrl(string $url): ?string
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        if ($path === '') {
            return null;
        }

        $dir = dirname($path);
        $file = basename($path);

        $newFile = preg_replace('/-\d+x\d+(?=\.[a-zA-Z0-9]+$|$)/', '', $file) ?? $file;
        $newFile = preg_replace('/-scaled(?=\.[a-zA-Z0-9]+$|$)/', '', $newFile) ?? $newFile;

        if ($newFile === $file) {
            return null;
        }

        $newPath = ($dir === '.' ? '' : $dir).'/'.$newFile;
        $components = parse_url($url);
        if (! is_array($components)) {
            return null;
        }

        $components['path'] = $newPath;

        return $this->buildUrl($components);
    }

    // ── Image candidate extraction ──────────────────────────────────────

    /**
     * Extract image candidate URLs from img[src], img[srcset], and image a[href].
     *
     * @return array<int, array{attribute_url: string, fetch_url: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>}>
     */
    public function extractImageCandidates(string $html): array
    {
        $candidates = [];
        $dom = $this->loadHtmlDocument($html);
        $xpath = new \DOMXPath($dom);
        $addCandidate = function (string $url, ?string $srcsetDescriptor = null, ?int $srcsetWidth = null) use (&$candidates): void {
            $attributeUrl = html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8');
            if (filter_var($attributeUrl, FILTER_VALIDATE_URL) === false) {
                return;
            }

            $candidates[$attributeUrl] ??= [
                'attribute_url' => $attributeUrl,
                'fetch_url' => $this->normalizeSourceUrl(strtok($attributeUrl, '?#') ?: $attributeUrl),
                'srcset_descriptors' => [],
                'srcset_widths' => [],
            ];

            if ($srcsetDescriptor !== null && $srcsetDescriptor !== '') {
                $candidates[$attributeUrl]['srcset_descriptors'][] = $srcsetDescriptor;
            }

            if ($srcsetWidth !== null) {
                $candidates[$attributeUrl]['srcset_widths'][] = $srcsetWidth;
            }
        };

        foreach ($xpath->query('//img') as $node) {
            /** @var \DOMElement $node */
            $src = trim((string) $node->getAttribute('src'));
            if ($src !== '') {
                $addCandidate($src);
            }

            $srcset = trim((string) $node->getAttribute('srcset'));
            if ($srcset !== '') {
                foreach ($this->parseSrcsetDescriptors($srcset) as $candidate) {
                    $addCandidate($candidate['url'], $candidate['descriptor'], $candidate['width']);
                }
            }
        }

        foreach ($xpath->query('//a[@href]') as $node) {
            /** @var \DOMElement $node */
            $href = trim((string) $node->getAttribute('href'));
            if ($href !== '' && $this->looksLikeUploadUrl($href)) {
                $addCandidate($href);
            }
        }

        return array_values($candidates);
    }

    /**
     * Parse a srcset attribute into [candidateUrl, descriptor] pairs.
     *
     * @return list<array{url: string, descriptor: string, width: ?int}>
     */
    public function parseSrcsetDescriptors(string $srcset): array
    {
        $entries = [];
        foreach (preg_split('/\s*,\s*/', trim($srcset)) ?: [] as $entry) {
            $parts = preg_split('/\s+/', trim($entry)) ?: [];
            if (! isset($parts[0]) || filter_var($parts[0], FILTER_VALIDATE_URL) === false) {
                continue;
            }
            $url = $parts[0];
            $descriptor = $parts[1] ?? '';
            $width = null;
            if (preg_match('/^(\d+)w$/i', $descriptor, $m)) {
                $width = (int) $m[1];
            } elseif (preg_match('/^(\d+)$/', $descriptor, $m)) {
                $width = (int) $m[1];
            }

            $entries[] = ['url' => $url, 'descriptor' => $descriptor, 'width' => $width];
        }

        return $entries;
    }

    /** Recover the pixel width from a `-WIDTHxHEIGHT` storage-path suffix. */
    public function extractWidthFromStoragePath(string $path): ?int
    {
        if (preg_match('/-(\d+)x\d+\.[a-zA-Z0-9]+$/', basename($path), $m)) {
            return (int) $m[1];
        }

        return null;
    }
}
