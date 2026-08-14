<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Concerns\BuildsPaginationEnvelope;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    use BuildsPaginationEnvelope;

    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query()
            ->with('user')
            ->orderByDesc('created_at');

        if ($request->filled('search')) {
            $search = LikePattern::contains((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('action_type', 'like', $search)
                    ->orWhere('module', 'like', $search)
                    ->orWhere('record_type', 'like', $search)
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', $search));
            });
        }

        if ($request->filled('user_id')) {
            $query->where('user_id', $request->input('user_id'));
        }

        if ($request->filled('action_type')) {
            $query->where('action_type', $request->input('action_type'));
        }

        if ($request->filled('module')) {
            $query->where('module', $request->input('module'));
        }

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->input('from'));
        }

        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->input('to'));
        }

        $paginated = $query->paginate(20);

        return response()->json([
            'data' => AuditLogResource::collection($paginated->items()),
            ...$this->buildPaginationEnvelope($paginated),
        ]);
    }

    public function show(AuditLog $auditLog): JsonResponse
    {
        $auditLog->load('user');

        return response()->json(['data' => new AuditLogResource($auditLog)]);
    }
}
