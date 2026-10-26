<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpsertHomepageSlideRequest;
use App\Http\Resources\Api\V1\Admin\HomepageSlideResource;
use App\Models\HomepageSlide;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class HomepageSlideController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return HomepageSlideResource::collection(
            HomepageSlide::query()->with('mediaFile')->paginate(15),
        );
    }

    public function store(UpsertHomepageSlideRequest $request): JsonResponse
    {
        $slide = HomepageSlide::create($request->validated());

        return HomepageSlideResource::make($slide->load('mediaFile'))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(HomepageSlide $homepageSlide): HomepageSlideResource
    {
        return HomepageSlideResource::make($homepageSlide->load('mediaFile'));
    }
}
