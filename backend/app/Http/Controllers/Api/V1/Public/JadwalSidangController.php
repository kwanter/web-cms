<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicSippScheduleResource;
use App\Models\SippSchedule;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JadwalSidangController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $keyword = trim((string) $request->string('keyword')->value());
        $likeKeyword = LikePattern::contains($keyword);
        $date = $request->string('date')->value() ?: null;

        $query = SippSchedule::query()
            ->public()
            ->when($date, fn ($builder) => $builder->whereDate('hearing_date', $date))
            ->when($keyword !== '', function ($builder) use ($likeKeyword): void {
                $builder->where(function ($nested) use ($likeKeyword): void {
                    $nested
                        ->where('case_number', 'like', $likeKeyword)
                        ->orWhere('agenda', 'like', $likeKeyword)
                        ->orWhere('parties_summary', 'like', $likeKeyword)
                        ->orWhere('courtroom', 'like', $likeKeyword);
                });
            });

        $schedules = $query->paginate(min(50, max(1, $request->integer('per_page', 12))));
        $schedules->through(fn (SippSchedule $s) => PublicSippScheduleResource::make($s));

        return response()->json($schedules);
    }
}
