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

    /**
     * Flat LengthAwarePaginator::toArray() envelope; items are
     * PublicSippScheduleResource.
     *
     * @return array{current_page: int, data: array<int, array{id: int, external_id: string, hearing_date: ?string, hearing_time: ?string, case_number: string, agenda: ?string, courtroom: ?string, parties_summary: ?string, source_url: string, raw_payload: ?array<mixed>, is_active: bool, last_seen_at: ?string, deactivated_at: ?string, created_at: ?string, updated_at: ?string}>, first_page_url: string, from: ?int, last_page: int, last_page_url: string, links: array<int, array{url: ?string, label: string, page: ?int, active: bool}>, next_page_url: ?string, path: string, per_page: int, prev_page_url: ?string, to: ?int, total: int}
     */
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

            // Explicit date bypasses the rolling-window clamp (scopePublic's
            // second parameter) so past hearing days remain queryable.
            $paginator = SippSchedule::query()
                ->public($date)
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
