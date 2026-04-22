# SIPP Schedule Sync — CMS Admin Button

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** Add a "Sinkronisasi" button in the CMS admin that triggers the SIPP schedule sync (same logic as `php artisan integrations:sync-sipp`) and shows the result.

**Architecture:** New `AdminSippScheduleController` exposes a `POST /api/v1/admin/sipp-schedules/sync` endpoint that calls `SippSyncService::sync()`. New CMS admin page at `/cms/dashboard/sipp-schedules/` shows last sync status and has a "Sinkronisasi Sekarang" button. No new data model — reuses `SippSchedule` + `IntegrationRun`.

**Scope decisions (out of scope for MVP):**
- Admin CRUD for individual schedule rows (toggle/delete)
- Cron scheduling (can be added via `app/Console/Kernel.php` later)
- Old record cleanup
- Email notifications on failure

---

## Decisions to Confirm Before Starting

1. **Sync button location:** Should it live at `/cms/dashboard/statistics/` (under existing statistics nav) or as its own `/cms/dashboard/sipp-schedules/` page?
2. **Who can trigger sync?** Both `admin_it` and `staff_humas` roles, or `admin_it` only?
3. **Show schedule list?** Should the page also list recent synced schedules (read-only), or just last run status + sync button?

---

## Files to Create / Modify

| File | Change |
|------|--------|
| `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php` | New — `sync()` + `status()` actions |
| `backend/routes/api.php` | New route: `POST/GET /admin/sipp-schedules` |
| `backend/app/Http/Resources/Api/V1/Admin/SippScheduleResource.php` | New — format SippSchedule for frontend |
| `backend/app/Http/Resources/Api/V1/Admin/IntegrationRunResource.php` | New — format IntegrationRun for frontend |
| `frontend/src/lib/cms-admin-types.ts` | New `AdminSippSchedule`, `AdminIntegrationRun` types |
| `frontend/src/lib/cms-admin-client.ts` | New `syncSippSchedules()`, `getSippScheduleStatus()` |
| `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx` | New CMS admin page |
| `frontend/src/app/cms/dashboard/layout.tsx` | Add nav item for Sipp Schedules |
| `frontend/src/app/cms/dashboard/statistics/page.tsx` | Add sync status card |

---

## Task 1: Backend — AdminSippScheduleController + Route

**Files:**
- Create: `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php`
- Create: `backend/app/Http/Resources/Api/V1/Admin/SippScheduleResource.php`
- Create: `backend/app/Http/Resources/Api/V1/Admin/IntegrationRunResource.php`
- Modify: `backend/routes/api.php`

- [ ] **Step 1: Create AdminSippScheduleController**

```php
<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\IntegrationRunResource;
use App\Http\Resources\Api\V1\Admin\SippScheduleResource;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Support\Integrations\SippSyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminSippScheduleController extends Controller
{
    public function status(): JsonResponse
    {
        $lastRun = IntegrationRun::where('integration_name', 'sipp')
            ->orderByDesc('started_at')
            ->first();

        $totalSchedules = SippSchedule::query()->count();
        $activeSchedules = SippSchedule::query()->where('is_active', true)->count();

        return response()->json([
            'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
            'stats' => [
                'total' => $totalSchedules,
                'active' => $activeSchedules,
            ],
        ]);
    }

    public function sync(): JsonResponse
    {
        $service = app(SippSyncService::class);

        try {
            $count = $service->sync();
            $lastRun = IntegrationRun::where('integration_name', 'sipp')
                ->orderByDesc('started_at')
                ->first();

            return response()->json([
                'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
                'synced_count' => $count,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Sinkronisasi gagal: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function index(Request $request): JsonResponse
    {
        $query = SippSchedule::query()->orderByDesc('hearing_date');

        if ($request->filled('date')) {
            $query->whereDate('hearing_date', $request->input('date'));
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search): void {
                $q->where('case_number', 'like', "%{$search}%")
                    ->orWhere('agenda', 'like', "%{$search}%");
            });
        }

        $schedules = $query->paginate(20);

        return response()->json([
            'data' => SippScheduleResource::collection($schedules->items()),
            'meta' => [
                'current_page' => $schedules->currentPage(),
                'last_page' => $schedules->lastPage(),
                'per_page' => $schedules->perPage(),
                'total' => $schedules->total(),
            ],
        ]);
    }
}
```

- [ ] **Step 2: Create SippScheduleResource**

```php
<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SippScheduleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'external_id' => $this->external_id,
            'hearing_date' => $this->hearing_date,
            'hearing_time' => $this->hearing_time,
            'case_number' => $this->case_number,
            'agenda' => $this->agenda,
            'courtroom' => $this->courtroom,
            'parties_summary' => $this->parties_summary,
            'source_url' => $this->source_url,
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
```

- [ ] **Step 3: Create IntegrationRunResource**

```php
<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class IntegrationRunResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'integration_name' => $this->integration_name,
            'source' => $this->source,
            'status' => $this->status,
            'items_synced' => $this->items_synced,
            'error_message' => $this->error_message,
            'started_at' => $this->started_at,
            'finished_at' => $this->finished_at,
        ];
    }
}
```

- [ ] **Step 4: Add route to api.php**

Find the existing admin routes block and add:

```php
Route::prefix('admin/sipp-schedules')->middleware(['web', 'auth:sanctum', 'admin.role'])->group(function (): void {
    Route::get('/', [AdminSippScheduleController::class, 'index']);
    Route::get('/status', [AdminSippScheduleController::class, 'status']);
    Route::post('/sync', [AdminSippScheduleController::class, 'sync']);
});
```

Also add the import at the top of api.php if not already present.

- [ ] **Step 5: Verify**

```bash
cd /Users/macbook/Documents/Developer/php/web-cms/backend
php artisan route:list --path=admin/sipp
php artisan test --filter=SippSync
```

- [ ] **Step 6: Commit**

```bash
git add backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php
git add backend/app/Http/Resources/Api/V1/Admin/SippScheduleResource.php
git add backend/app/Http/Resources/Api/V1/Admin/IntegrationRunResource.php
git add backend/routes/api.php
git commit -m "feat(cms): add admin SIPP schedule sync API endpoint"
```

---

## Task 2: Frontend — Types + Client

**Files:**
- Modify: `frontend/src/lib/cms-admin-types.ts`
- Modify: `frontend/src/lib/cms-admin-client.ts`

- [ ] **Step 1: Add types**

```typescript
// ── Admin SIPP Schedule ─────────────────────────────────────

export type AdminSippSchedule = {
  id: number;
  external_id: string;
  hearing_date: string;
  hearing_time: string;
  case_number: string;
  agenda: string;
  courtroom: string | null;
  parties_summary: string | null;
  source_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminIntegrationRun = {
  id: number;
  integration_name: string;
  source: string | null;
  status: "running" | "success" | "failed";
  items_synced: number | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
};

export type AdminSippStatusResponse = {
  data: AdminIntegrationRun | null;
  stats: {
    total: number;
    active: number;
  };
};

export type AdminSippSyncResponse = {
  data: AdminIntegrationRun | null;
  synced_count: number;
  message?: string;
};
```

- [ ] **Step 2: Add client functions to cms-admin-client.ts**

Add these exports to `cms-admin-client.ts`:

```typescript
export async function syncSippSchedules(): Promise<AdminSippSyncResponse> {
  return adminRequest<AdminSippSyncResponse>("admin/sipp-schedules/sync", {
    method: "POST",
  });
}

export async function getSippScheduleStatus(): Promise<AdminSippStatusResponse> {
  return adminRequest<AdminSippStatusResponse>("admin/sipp-schedules/status");
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/cms-admin-types.ts frontend/src/lib/cms-admin-client.ts
git commit -m "feat(cms): add SIPP schedule admin types and client functions"
```

---

## Task 3: Frontend — CMS Admin Page + Nav

**Files:**
- Create: `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx`
- Modify: `frontend/src/app/cms/dashboard/layout.tsx` (add nav item)

- [ ] **Step 1: Create CMS admin page**

```typescript
"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  getSippScheduleStatus,
  syncSippSchedules,
} from "@/lib/cms-admin-client";
import type { AdminIntegrationRun, AdminSippSchedule } from "@/lib/cms-admin-types";

function formatDateTime(dt: string | null): string {
  if (!dt) return "-";
  return new Date(dt).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function SyncStatusCard({ run, syncing, onSync }: {
  run: AdminIntegrationRun | null;
  syncing: boolean;
  onSync: () => void;
}) {
  const statusVariant = run?.status === "success" ? "default"
    : run?.status === "failed" ? "destructive"
    : "secondary";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi SIPP</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>
            {run?.status ?? "Belum pernah"}
          </Badge>
          {run?.items_synced != null && (
            <span className="text-sm text-muted-foreground">
              {run.items_synced} jadwal disinkronkan
            </span>
          )}
        </div>
        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}
        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}
        <Button onClick={onSync} disabled={syncing}>
          {syncing ? "Menyinkronkan..." : "Sinkronisasi Sekarang"}
        </Button>
      </CardContent>
    </Card>
  );
}

function ScheduleStats({ stats }: { stats: { total: number; active: number } }) {
  return (
    <div className="flex gap-4">
      <div className="text-sm">
        <span className="text-muted-foreground">Total: </span>
        <span className="font-medium">{stats.total}</span>
      </div>
      <div className="text-sm">
        <span className="text-muted-foreground">Aktif: </span>
        <span className="font-medium">{stats.active}</span>
      </div>
    </div>
  );
}

export default function SippSchedulesPage() {
  const [status, setStatus] = useState<AdminIntegrationRun | null>(null);
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [schedules, setSchedules] = useState<AdminSippSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getSippScheduleStatus();
      setStatus(res.data);
      setStats(res.stats);
    } catch { /* non-blocking */ }
  }, []);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (date) params.date = date;
      if (search) params.search = search;
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL ?? "http://localhost:8000/api/v1"}/admin/sipp-schedules?${new URLSearchParams(params as Record<string, string>)}`,
        { credentials: "include" }
      );
      const data = await res.json();
      setSchedules(Array.isArray(data.data) ? data.data : []);
      setPage(data.meta?.current_page ?? 1);
      setTotalPages(data.meta?.last_page ?? 1);
      setTotal(data.meta?.total ?? 0);
    } catch { /* handled */ } finally {
      setLoading(false);
    }
  }, [page, date, search]);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);
  useEffect(() => { fetchSchedules(); }, [fetchSchedules]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncSippSchedules();
      await fetchStatus();
      await fetchSchedules();
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jadwal Sidang SIPP</h1>
          <p className="text-sm text-muted-foreground">
            Data dari sipp.pn-tanahgrogot.go.id
          </p>
        </div>
        <ScheduleStats stats={stats} />
      </div>

      <SyncStatusCard run={status} syncing={syncing} onSync={handleSync} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Jadwal</CardTitle>
          <div className="flex gap-2 mt-2">
            <Input
              type="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); setPage(1); }}
              className="max-w-xs"
            />
            <Input
              placeholder="Cari nomor perkara atau agenda..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>Jam</TableHead>
                <TableHead>Nomor Perkara</TableHead>
                <TableHead>Agenda</TableHead>
                <TableHead>Ruangan</TableHead>
                <TableHead>Para Pihak</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">Memuat...</TableCell>
                </TableRow>
              ) : schedules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Tidak ada jadwal ditemukan.
                  </TableCell>
                </TableRow>
              ) : (
                schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{new Date(s.hearing_date).toLocaleDateString("id-ID")}</TableCell>
                    <TableCell>{s.hearing_time}</TableCell>
                    <TableCell className="font-medium">{s.case_number}</TableCell>
                    <TableCell>{s.agenda}</TableCell>
                    <TableCell>{s.courtroom ?? "-"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.parties_summary ?? "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Halaman {page} dari {totalPages} ({total} jadwal)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Sebelumnya
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}>
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2: Add nav item to layout**

In `frontend/src/app/cms/dashboard/layout.tsx`, add "Jadwal Sidang SIPP" nav item to the sidebar navigation alongside "Statistik Perkara".

- [ ] **Step 3: Lint + test**

```bash
cd frontend && npm run lint -- --quiet && npm run test -- --run
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/cms/dashboard/sipp-schedules/page.tsx
git add frontend/src/app/cms/dashboard/layout.tsx
git commit -m "feat(cms): add SIPP schedule admin page with sync button"
```

---

## Progress Checklist

- [x] Task 1: Backend API (Controller + Resources + Route) — `f1be5cf` (backend commit from agent)
- [x] Task 2: Frontend types + client functions — `f6ecae0`
- [x] Task 3: CMS admin page + nav — `dec4f5e` (amended with TS fix)
- [x] TS type fix: `URLSearchParams` cast in `fetchSchedules`

**Backend:** 73 tests, 303 assertions ✅
**Frontend:** 15 tests, lint clean ✅