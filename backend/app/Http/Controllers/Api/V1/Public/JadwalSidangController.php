<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\SippSchedule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JadwalSidangController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $keyword = trim((string) $request->string('keyword')->value());
        $date = $request->string('date')->value() ?: null;

        $query = SippSchedule::query()
            ->public()
            ->when($date, fn ($builder) => $builder->whereDate('hearing_date', $date))
            ->when($keyword !== '', function ($builder) use ($keyword): void {
                $builder->where(function ($nested) use ($keyword): void {
                    $nested
                        ->where('case_number', 'like', "%{$keyword}%")
                        ->orWhere('agenda', 'like', "%{$keyword}%")
                        ->orWhere('parties_summary', 'like', "%{$keyword}%")
                        ->orWhere('courtroom', 'like', "%{$keyword}%");
                });
            });

        return response()->json($query->paginate($request->integer('per_page', 12)));
    }
}
