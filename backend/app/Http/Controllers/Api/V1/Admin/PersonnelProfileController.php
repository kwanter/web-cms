<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\PersonnelProfileResource;
use App\Models\MediaFile;
use App\Models\PersonnelProfile;
use App\Support\AllowedUploads;
use App\Support\LikePattern;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class PersonnelProfileController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'category' => ['nullable', Rule::in(['role_model', 'change_agent'])],
            'is_active' => ['nullable', 'boolean'],
            'search' => ['nullable', 'string', 'max:255'],
        ]);

        return PersonnelProfileResource::collection(PersonnelProfile::query()
            ->when($request->filled('category'), fn ($q) => $q->where('category', $request->input('category')))
            ->when($request->filled('is_active'), fn ($q) => $q->where('is_active', $request->boolean('is_active')))
            ->when($request->filled('search'), fn ($q) => $q->where('name', 'like', LikePattern::contains($request->string('search')->value())))
            ->orderBy('sort_order')->orderBy('id')->paginate(15));
    }

    public function store(Request $request): JsonResponse
    {
        $profile = $this->save($request, new PersonnelProfile);

        return response()->json(['data' => new PersonnelProfileResource($profile)], 201);
    }

    public function show(PersonnelProfile $personnelProfile): PersonnelProfileResource
    {
        return new PersonnelProfileResource($personnelProfile);
    }

    public function update(Request $request, PersonnelProfile $personnelProfile): PersonnelProfileResource
    {
        return new PersonnelProfileResource($this->save($request, $personnelProfile));
    }

    private function save(Request $request, PersonnelProfile $profile): PersonnelProfile
    {
        $required = $profile->exists ? 'sometimes' : 'required';
        $data = $request->validate([
            'category' => [$required, 'required', Rule::in(['role_model', 'change_agent'])],
            'name' => [$required, 'required', 'string', 'max:255'],
            'position' => [$required, 'required', 'string', 'max:255'],
            'period' => [$required, 'required', 'string', 'max:100'],
            'photo' => [$profile->exists ? 'sometimes' : 'required_without:media_file_id', $profile->exists ? 'required' : 'filled', 'prohibits:media_file_id', 'image', ...AllowedUploads::rules('personnel_profile'), 'max:5120'],
            'media_file_id' => ['sometimes', 'required', 'integer', 'prohibits:photo'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0', 'max:2147483647'],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ]);
        unset($data['photo'], $data['media_file_id']);
        $oldPath = $profile->photo_path;
        $newPath = null;
        try {
            if ($request->hasFile('photo')) {
                $newPath = $request->file('photo')->store('personnel-profiles', 'public');
                if ($newPath === false) {
                    throw new \RuntimeException('Unable to store personnel profile photo.');
                }
            } elseif ($request->filled('media_file_id')) {
                $media = MediaFile::query()->find($request->integer('media_file_id'));
                if (! $media || $media->disk !== 'public') {
                    throw ValidationException::withMessages(['media_file_id' => 'Berkas gambar tidak tersedia.']);
                }
                $root = realpath(Storage::disk('public')->path(''));
                $path = realpath(Storage::disk('public')->path($media->path));
                if ($root === false || $path === false || ! str_starts_with($path, $root.DIRECTORY_SEPARATOR) || ! is_file($path)) {
                    throw ValidationException::withMessages(['media_file_id' => 'Berkas gambar tidak tersedia.']);
                }
                $file = new UploadedFile($path, $media->original_name, null, null, true);
                $validator = Validator::make(['media_file_id' => $file], [
                    'media_file_id' => ['required', 'image', ...AllowedUploads::rules('personnel_profile'), 'max:5120'],
                ]);
                $validator->validate();
                $newPath = $file->store('personnel-profiles', 'public');
                if ($newPath === false) {
                    throw new \RuntimeException('Unable to store personnel profile photo.');
                }
            }
            DB::transaction(function () use ($profile, $data, $newPath): void {
                $profile->fill($data);
                if ($newPath !== null) {
                    $profile->photo_path = $newPath;
                }
                $profile->save();
            });
        } catch (Throwable $error) {
            if ($newPath) {
                $this->deleteOwnedPhoto($newPath);
            }
            if ($error instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['is_active' => 'Hanya satu Role Model yang boleh aktif. Nonaktifkan profil lama terlebih dahulu.']);
            }
            throw $error;
        }
        if ($newPath && $oldPath) {
            $this->deleteOwnedPhoto($oldPath);
        }

        return $profile->refresh();
    }

    public function destroy(PersonnelProfile $personnelProfile): JsonResponse
    {
        $path = $personnelProfile->photo_path;
        $personnelProfile->delete();
        $this->deleteOwnedPhoto($path);

        return response()->json(null, 204);
    }

    private function deleteOwnedPhoto(?string $path): void
    {
        if ($path !== null && dirname($path) === 'personnel-profiles') {
            Storage::disk('public')->delete($path);
        }
    }
}
