<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\ApplicationResource;
use App\Models\Application;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class ApplicationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $items = Application::query()
            ->when(
                $request->has('category'),
                fn ($query) => $query->where('category', $request->string('category')->value())
            )
            ->when(
                $request->boolean('is_active', false) === true || $request->has('is_active'),
                fn ($query) => $query->where('is_active', $request->boolean('is_active'))
            )
            ->when(
                $request->string('search')->isNotEmpty(),
                fn ($query) => $query->where('name', 'like', LikePattern::contains($request->string('search')->value()))
            )
            ->orderBy('sort_order')
            ->latest()
            ->paginate(15);

        return ApplicationResource::collection($items);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'unique:applications,slug'],
            'description' => ['nullable', 'string'],
            'url_link' => ['required', 'string', 'url', 'max:2048'],
            'icon' => ['nullable', 'image', 'max:5120'],
            // Sidebar and internal-innovation entries require a banner asset so
            // the homepage slider has a dedicated visual (ported from the retired
            // Filament Applications resource form).
            'banner' => [
                'image',
                'max:10240',
                Rule::requiredIf(fn () => $request->input('location') === 'sidebar' || $request->input('category') === 'inovasi_internal'),
            ],
            'category' => ['nullable', 'string', 'in:mahkamah_agung,pn,layanan,inovasi_internal'],
            'location' => ['nullable', 'string', 'in:homepage,sidebar'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $data = [
            'name' => $validated['name'],
            'slug' => $validated['slug'],
            'description' => $validated['description'] ?? null,
            'url_link' => $validated['url_link'],
            'category' => $validated['category'] ?? 'layanan',
            'location' => $validated['location'] ?? 'homepage',
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
            'disk' => 'public',
        ];

        if ($request->hasFile('icon')) {
            $data['icon_path'] = $request->file('icon')->store('applications/icons', 'public');
        }

        if ($request->hasFile('banner')) {
            $data['banner_path'] = $request->file('banner')->store('applications/banners', 'public');
        }

        $application = Application::query()->create($data);

        return response()->json(
            ApplicationResource::make($application),
            Response::HTTP_CREATED
        );
    }

    public function show(Application $application): ApplicationResource
    {
        return ApplicationResource::make($application);
    }

    public function update(Request $request, Application $application): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'slug' => ['sometimes', 'required', 'string', 'max:255', 'unique:applications,slug,'.$application->id],
            'description' => ['nullable', 'string'],
            'url_link' => ['sometimes', 'required', 'string', 'url', 'max:2048'],
            'icon' => ['nullable', 'image', 'max:5120'],
            'banner' => ['nullable', 'image', 'max:10240'],
            'category' => ['nullable', 'string', 'in:mahkamah_agung,pn,layanan,inovasi_internal'],
            'location' => ['nullable', 'string', 'in:homepage,sidebar'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $data = [
            'name' => $validated['name'] ?? $application->name,
            'slug' => $validated['slug'] ?? $application->slug,
            'description' => $validated['description'] ?? $application->description,
            'url_link' => $validated['url_link'] ?? $application->url_link,
            'category' => $validated['category'] ?? $application->category,
            'location' => $validated['location'] ?? $application->location,
            'sort_order' => $validated['sort_order'] ?? $application->sort_order,
            'is_active' => $validated['is_active'] ?? $application->is_active,
        ];

        if ($request->hasFile('icon')) {
            if ($application->icon_path && $application->disk) {
                Storage::disk($application->disk)->delete($application->icon_path);
            }

            $data['icon_path'] = $request->file('icon')->store('applications/icons', 'public');
            $data['disk'] = 'public';
        }

        if ($request->hasFile('banner')) {
            $this->deleteBanner($application);

            $data['banner_path'] = $request->file('banner')->store('applications/banners', 'public');
            $data['disk'] = 'public';
        }

        $application->update($data);

        return response()->json(ApplicationResource::make($application));
    }

    public function destroy(Application $application): JsonResponse
    {
        if ($application->icon_path && $application->disk) {
            Storage::disk($application->disk)->delete($application->icon_path);
        }

        $this->deleteBanner($application);

        $application->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    private function deleteBanner(Application $application): void
    {
        if ($application->banner_path && $application->disk) {
            Storage::disk($application->disk)->delete(array_filter([
                $application->banner_path,
                $application->serviceThumbnailPath(),
            ]));
        }
    }
}
