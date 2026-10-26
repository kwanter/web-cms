<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Services\HomepageService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Throwable;

class HomepageController extends Controller
{
    public function __construct(
        private readonly HomepageService $homepageService,
    ) {}

    /**
     * Read the signed public homepage.
     *
     * Runtime signing uses HMAC-SHA256 over timestamp.METHOD.path.sha256(body),
     * with a 300-second clock window. A missing or invalid signature returns 401.
     * The optional build-v1 key uses the query-bound canonical string and a
     * separate credential; it permits GET only with a -120/+30-second window.
     */
    #[HeaderParameter('X-API-Timestamp', description: 'Unix timestamp in seconds used for HMAC signing.', required: true, type: 'string')]
    #[HeaderParameter('X-API-Signature', description: 'Hexadecimal HMAC-SHA256 signature; never send the shared secret.', required: true, type: 'string')]
    #[HeaderParameter('X-API-Key-Id', description: 'Omit for runtime signing. Use build-v1 only with the separate build credential.', type: "'build-v1'")]
    #[Response(status: 401, description: 'Missing, invalid, expired, or unknown signing credentials.', type: 'array{error: string, message: string}')]
    public function __invoke(): JsonResponse
    {
        try {
            return response()->json($this->homepageService->make());
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'settings' => [],
                'navigation' => [],
                'hero' => [],
                'latest_topics' => [],
                'applications' => [],
                'stats' => [],
                '_error' => 'Homepage unavailable.',
            ], 503);
        }
    }
}
