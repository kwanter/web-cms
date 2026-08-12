<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicSippScheduleResource;
use App\Models\SippSchedule;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JadwalSidangController extends Controller
{
    use CachesPublicResponses;

    public function __invoke(Request $request): JsonResponse
    {
        $keyword = trim((string) $request->string('keyword')->value());
        $date = $request->string('date')->value() ?: null;
        $perPage = min(50, max(1, $request->integer('per_page', 12)));

        $params = [
            'keyword' => $keyword,
            'date' => $date,
            'per_page' => $perPage,
            'page' => $request->integer('page', 1),
        ];

        $data = $this->cachePublicly('jadwal-sidang', function () use ($keyword, $date, $perPage) {
            $likeKeyword = LikePattern::contains($keyword);

            $paginator = SippSchedule::query()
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
                })
                ->paginate($perPage);

            $paginator->through(fn (SippSchedule $s) => PublicSippScheduleResource::make($s));

            return $paginator->toArray();
        }, $params);

        return response()->json($data);
    }
}
