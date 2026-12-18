<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpsertHomepageSlideRequest;
use App\Http\Resources\Api\V1\Admin\HomepageSlideResource;
use App\Models\HomepageSlide;
use Dedoc\Scramble\Attributes\CookieParameter;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class HomepageSlideController extends Controller
{
    /**
     * List homepage slides for Admin IT.
     *
     * The CMS SPA uses a Sanctum cookie session on the isolated CMS API host.
     * Send the exact configured CMS Origin. Staff receives 403; the public API
     * host returns 404. Sanctum bearer authentication remains supported by the
     * existing auth middleware; SPA clients use the documented session cookie.
     */
    #[HeaderParameter('Origin', description: 'Exact CMS frontend origin configured by CMS_FRONTEND_URL.', required: true, type: 'string')]
    #[CookieParameter('web-cms-admin-session', description: 'Sanctum SPA session cookie (SESSION_COOKIE deployment setting). Used instead of a bearer token by the CMS SPA.', type: 'string')]
    #[ApiResponse(status: 403, description: 'The user is not Admin IT, or the CMS Origin is invalid.', type: 'array{message: string}')]
    public function index(): AnonymousResourceCollection
    {
        return HomepageSlideResource::collection(
            HomepageSlide::query()->with('mediaFile')->paginate(15),
        );
    }

    /**
     * Create a homepage slide for Admin IT.
     *
     * Use a Sanctum cookie session on the CMS API host with the exact CMS Origin.
     * First fetch GET /api/v1/auth/csrf-token, then send the returned token in
     * X-CSRF-TOKEN. An invalid CSRF token returns 419 without a write.
     * Select an existing non-trashed public JPEG, PNG, or WebP; animated or
     * indeterminate PNG/WebP returns 422. Media is referenced, not uploaded here.
     * Supply both CTA fields or clear both. Destinations must be a safe same-site
     * root-relative path or an HTTP(S) URL without credentials. New slides default
     * to inactive with sort_order 0. Validation failures retain the usual field
     * error envelope and do not persist a partial record.
     */
    #[HeaderParameter('Origin', description: 'Exact CMS frontend origin configured by CMS_FRONTEND_URL.', required: true, type: 'string')]
    #[CookieParameter('web-cms-admin-session', description: 'Sanctum SPA session cookie (SESSION_COOKIE deployment setting). Used instead of a bearer token by the CMS SPA.', type: 'string')]
    #[HeaderParameter('X-CSRF-TOKEN', description: 'Session CSRF token obtained from GET /api/v1/auth/csrf-token; required for cookie-session mutations.', required: true, type: 'string')]
    #[ApiResponse(status: 403, description: 'The user is not Admin IT, or the CMS Origin is invalid.', type: 'array{message: string}')]
    #[ApiResponse(status: 419, description: 'Cookie-session CSRF token mismatch.', type: 'array{message: string}')]
    public function store(UpsertHomepageSlideRequest $request): JsonResponse
    {
        $slide = HomepageSlide::create($request->validated());

        return HomepageSlideResource::make($slide->load('mediaFile'))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Inspect a homepage slide for Admin IT.
     *
     * Use a Sanctum cookie session on the isolated CMS API host and send the
     * exact configured CMS Origin. Staff receives 403; unknown IDs and requests
     * on the public API host return 404. Image URLs can be null after media loss.
     */
    #[HeaderParameter('Origin', description: 'Exact CMS frontend origin configured by CMS_FRONTEND_URL.', required: true, type: 'string')]
    #[CookieParameter('web-cms-admin-session', description: 'Sanctum SPA session cookie (SESSION_COOKIE deployment setting). Used instead of a bearer token by the CMS SPA.', type: 'string')]
    #[ApiResponse(status: 403, description: 'The user is not Admin IT, or the CMS Origin is invalid.', type: 'array{message: string}')]
    public function show(HomepageSlide $homepageSlide): HomepageSlideResource
    {
        return HomepageSlideResource::make($homepageSlide->load('mediaFile'));
    }

    /**
     * Update a slide using merged-state validation.
     *
     * Both PUT and PATCH preserve omitted fields. Send both CTA fields as null
     * to clear the destination; a half-cleared pair or unsafe URL returns 422
     * without writes. Replacing an image or activating an inactive slide requires
     * eligible public media, including confirmed static PNG or WebP; animated or
     * indeterminate images return 422. Existing image-less records permit text
     * repair and deactivation without selecting media. Explicit null media IDs
     * are not accepted. Use the CMS Origin, session cookie, and CSRF header.
     */
    #[HeaderParameter('Origin', description: 'Exact CMS frontend origin configured by CMS_FRONTEND_URL.', required: true, type: 'string')]
    #[HeaderParameter('X-CSRF-TOKEN', description: 'Session CSRF token obtained from GET /api/v1/auth/csrf-token.', required: true, type: 'string')]
    #[ApiResponse(status: 403, description: 'The user is not Admin IT, or the CMS Origin is invalid.', type: 'array{message: string}')]
    #[ApiResponse(status: 419, description: 'Cookie-session CSRF token mismatch.', type: 'array{message: string}')]
    public function update(UpsertHomepageSlideRequest $request, HomepageSlide $homepageSlide): HomepageSlideResource
    {
        $homepageSlide->update($request->slideData());

        return HomepageSlideResource::make($homepageSlide->load('mediaFile'));
    }

    /**
     * Delete the slide while retaining shared media.
     *
     * Requires Admin IT, the CMS Origin, session cookie, and CSRF header.
     * Only the slide record is deleted; shared media rows and bytes remain.
     */
    #[HeaderParameter('Origin', description: 'Exact CMS frontend origin configured by CMS_FRONTEND_URL.', required: true, type: 'string')]
    #[HeaderParameter('X-CSRF-TOKEN', description: 'Session CSRF token obtained from GET /api/v1/auth/csrf-token.', required: true, type: 'string')]
    #[ApiResponse(status: 403, description: 'The user is not Admin IT, or the CMS Origin is invalid.', type: 'array{message: string}')]
    #[ApiResponse(status: 419, description: 'Cookie-session CSRF token mismatch.', type: 'array{message: string}')]
    public function destroy(HomepageSlide $homepageSlide): Response
    {
        $homepageSlide->delete();

        return response()->noContent();
    }
}
