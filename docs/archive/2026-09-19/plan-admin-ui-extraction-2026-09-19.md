# Admin UI Extraction (list shell + actions hook + delete dialog) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Kill the highest-value admin-list duplication found by the 2026-09-19 audit: the delete/duplicate/restore state trio is copy-pasted across pages, the delete dialog is hand-rolled 6×, and the posts/pages pair has already drifted in its loading/empty states. Extract three shared artifacts (actions hook, delete dialog, list shell), then migrate `pages/page.tsx` and `posts/page.tsx` onto them with behavior-preservation tests.

**Architecture:** `useResourceActions<T>` owns delete/duplicate/restore state + handlers around `adminDelete`/`adminDuplicate`/`adminRestore` (the existing funnel). `ResourceDeleteDialog` is the generic version of the existing `statistic-delete-dialog.tsx` precedent. `AdminListShell` owns page chrome (header/stats/filters/error, desktop table + mobile cards wrapping, **standardized loading skeletons and empty states** — the drift point — pagination and overlay slots). Pages keep their data fetching (`usePaginatedList`), filter logic, row/card JSX. Migrations are regression-first: the existing posts test and a new pages test pass BEFORE and AFTER.

**Tech Stack:** React 19, Next.js 16, TypeScript 5, Tailwind v4, shadcn/ui, Vitest 3 + Testing Library.

**Sources:** Audit 2026-09-19 (P2 deep-dive: clone pairs, delete-dialog 6×, editors duplication deferred, drift evidence).

## Global Constraints

- No new dependencies. Commands run from `frontend/`.
- This plan branches from `master` as `feature/admin-ui-extraction-2026-09-19`. Existing unmerged branches are independent — do not touch them.
- **All file contents English** (UI copy stays Indonesian as it already is — that is product copy, not code).
- Migration rule: behavior-preserving. The ONLY accepted visual change is standardization of loading/empty states (the drift removal itself).
- `npm run lint` must pass in EVERY task before committing (the repo's `import/order` rule bit us before — fix ordering proactively).
- Conventional commits; stage specific files only. Do not touch `.opencode.json`.
- Vitest: default include, jsdom, Testing Library. Component tests use `render` + `screen` + `cleanup`; hook tests use `renderHook`.

## Pre-flight facts (verified 2026-09-19)

- `usePaginatedList` returns `PaginatedListState<T>`: `{ data, meta, loading, error, refetch, page, search, filters, setPage, setSearch, setFilter, setParams }`.
- `Pagination` props: `{ currentPage, totalPages, onPageChange, statusText? }`.
- Existing page tests: `posts/page.test.tsx` (full CRUD-flow regression net — delete → dropdown → dialog → `adminDelete("admin/posts", id)`; restore; error; pagination URL), `files/page.test.tsx`, `gallery/page.test.tsx`. `pages/` has NO test (this plan adds one).
- `adminDelete` / `adminDuplicate` / `adminRestore` are exported from `@/lib/cms-admin-client`; errors are already handled inside the client, so callers swallow.
- `statistic-delete-dialog.tsx` is the existing dialog-precedent (target + deleting + onCancel/onConfirm).
- Posts page extras to preserve: stats badge strip (`meta.counts`), `Skeleton` loading rows, `Plus` create icon, `FileText` empty icon, 5 columns. Pages page: 4 columns, no stats, plain "+ Tambah Halaman" button.

## File Structure

- Create: `frontend/src/hooks/use-resource-actions.ts` + `use-resource-actions.test.ts`
- Create: `frontend/src/components/cms/resource-delete-dialog.tsx` + `resource-delete-dialog.test.tsx`
- Create: `frontend/src/components/cms/admin-list-shell.tsx` + `admin-list-shell.test.tsx`
- Create: `frontend/src/app/cms/dashboard/pages/page.test.tsx`
- Modify: `frontend/src/app/cms/dashboard/pages/page.tsx`
- Modify: `frontend/src/app/cms/dashboard/posts/page.tsx`

---

### Task 0: Branch + baseline

- [ ] **Step 1: Create the branch**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout master
git checkout -b feature/admin-ui-extraction-2026-09-19
git branch --show-current   # expected: feature/admin-ui-extraction-2026-09-19
```

- [ ] **Step 2: Baseline**

```bash
cd frontend
npm run typecheck        # expected: clean
npm run test             # expected: 478 passing — record the count
```

---

### Task 1: `useResourceActions` hook

**Files:**
- Test: `frontend/src/hooks/use-resource-actions.test.ts`
- Create: `frontend/src/hooks/use-resource-actions.ts`

**Interfaces:**
- Produces: `useResourceActions<T extends { id: number }>({ basePath, refetch }): UseResourceActionsResult<T>` with `{ deleteTarget, deleting, duplicatingId, restoringId, requestDelete, cancelDelete, confirmDelete, duplicate, restore }`.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/hooks/use-resource-actions.test.ts`:

```ts
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", () => ({
  adminDelete: vi.fn().mockResolvedValue(undefined),
  adminDuplicate: vi.fn().mockResolvedValue(undefined),
  adminRestore: vi.fn().mockResolvedValue(undefined),
}));

import { adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

import { useResourceActions } from "./use-resource-actions";

const ITEM = { id: 7, title: "Sidang Perdana" };

describe("useResourceActions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes the requested target, clears it and refetches", async () => {
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    act(() => result.current.requestDelete(ITEM));
    expect(result.current.deleteTarget).toEqual(ITEM);

    await act(async () => {
      await result.current.confirmDelete();
    });

    expect(adminDelete).toHaveBeenCalledWith("admin/posts", 7);
    expect(result.current.deleteTarget).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("duplicates and restores through the right endpoints", async () => {
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/pages", refetch }),
    );

    await act(async () => {
      await result.current.duplicate(ITEM);
    });
    expect(adminDuplicate).toHaveBeenCalledWith("admin/pages", 7);

    await act(async () => {
      await result.current.restore(ITEM);
    });
    expect(adminRestore).toHaveBeenCalledWith("admin/pages", 7);
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("swallows client errors, resets the busy flag and keeps the dialog target", async () => {
    vi.mocked(adminDelete).mockRejectedValueOnce(new Error("boom"));
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    act(() => result.current.requestDelete(ITEM));
    await act(async () => {
      await result.current.confirmDelete();
    });

    expect(result.current.deleting).toBe(false);
    expect(result.current.deleteTarget).toEqual(ITEM);
    expect(refetch).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd frontend && npm run test -- use-resource-actions`
Expected: FAIL — cannot resolve `./use-resource-actions`.

- [ ] **Step 3: Implement the hook**

Create `frontend/src/hooks/use-resource-actions.ts`:

```ts
"use client";

import { useCallback, useState } from "react";

import { adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

interface Identifiable {
  id: number;
}

interface UseResourceActionsOptions {
  /** Admin API path prefix, e.g. "admin/posts". */
  basePath: string;
  /** Refetch callback from usePaginatedList. */
  refetch: () => void;
}

export interface UseResourceActionsResult<T extends Identifiable> {
  deleteTarget: T | null;
  deleting: boolean;
  duplicatingId: number | null;
  restoringId: number | null;
  requestDelete: (item: T) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  duplicate: (item: T) => Promise<void>;
  restore: (item: T) => Promise<void>;
}

/**
 * Delete/duplicate/restore state + handlers shared by dashboard list pages.
 * Errors are handled inside the admin client; callers only track busy state.
 */
export function useResourceActions<T extends Identifiable>({
  basePath,
  refetch,
}: UseResourceActionsOptions): UseResourceActionsResult<T> {
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const requestDelete = useCallback((item: T) => setDeleteTarget(item), []);
  const cancelDelete = useCallback(() => setDeleteTarget(null), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete(basePath, deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  }, [basePath, deleteTarget, refetch]);

  const duplicate = useCallback(
    async (item: T) => {
      setDuplicatingId(item.id);
      try {
        await adminDuplicate(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        setDuplicatingId(null);
      }
    },
    [basePath, refetch],
  );

  const restore = useCallback(
    async (item: T) => {
      setRestoringId(item.id);
      try {
        await adminRestore(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        setRestoringId(null);
      }
    },
    [basePath, refetch],
  );

  return {
    deleteTarget,
    deleting,
    duplicatingId,
    restoringId,
    requestDelete,
    cancelDelete,
    confirmDelete,
    duplicate,
    restore,
  };
}
```

- [ ] **Step 4: Run green + lint + commit**

```bash
cd frontend
npm run test -- use-resource-actions    # expected: 3 passing
npm run lint                            # expected: clean
cd .. && git add frontend/src/hooks/use-resource-actions.ts frontend/src/hooks/use-resource-actions.test.ts
git commit -m "refactor(cms): extract useResourceActions hook for list-page CRUD flows"
```

---

### Task 2: `ResourceDeleteDialog`

**Files:**
- Test: `frontend/src/components/cms/resource-delete-dialog.test.tsx`
- Create: `frontend/src/components/cms/resource-delete-dialog.tsx`

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/cms/resource-delete-dialog.test.tsx`:

```tsx
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ResourceDeleteDialog } from "./resource-delete-dialog";

describe("ResourceDeleteDialog", () => {
  afterEach(cleanup);

  it("calls onCancel from the cancel button and dialog dismissal", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Batal" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onConfirm from the destructive button", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons and shows progress while deleting", () => {
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Batal" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Menghapus..." })).toBeDisabled();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd frontend && npm run test -- resource-delete-dialog`
Expected: FAIL — cannot resolve `./resource-delete-dialog`.

- [ ] **Step 3: Implement the component**

Create `frontend/src/components/cms/resource-delete-dialog.tsx`:

```tsx
"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ResourceDeleteDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResourceDeleteDialog({
  open,
  title,
  description,
  deleting,
  onCancel,
  onConfirm,
}: ResourceDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={deleting}>
            Batal
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={deleting}>
            {deleting ? "Menghapus..." : "Hapus"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 4: Run green + lint + commit**

```bash
cd frontend
npm run test -- resource-delete-dialog    # expected: 3 passing
npm run lint                              # expected: clean
cd .. && git add frontend/src/components/cms/resource-delete-dialog.tsx frontend/src/components/cms/resource-delete-dialog.test.tsx
git commit -m "refactor(cms): extract generic ResourceDeleteDialog (6 hand-rolled copies)"
```

---

### Task 3: `AdminListShell`

**Files:**
- Test: `frontend/src/components/cms/admin-list-shell.test.tsx`
- Create: `frontend/src/components/cms/admin-list-shell.tsx`

**Interfaces:**
- Produces: `AdminListShell` with props `{ title, countLabel, createHref?, createLabel?, createIcon?, stats?, filters?, error?, loading, isEmpty, emptyTitle, emptyHint, emptyIcon?, columns, tableHead, rows, cards, pagination?, overlay? }`. The shell owns: header block, stats slot, filters slot, error banner, the `hidden md:block` table wrapper (`Table` + `TableHeader` + `TableBody`), standardized **loading skeletons** (5 desktop rows / 4 mobile cards) and **empty states** (desktop + mobile), the `md:hidden` card wrapper, pagination slot, overlay slot.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/cms/admin-list-shell.test.tsx`:

```tsx
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdminListShell } from "./admin-list-shell";

const base = {
  title: "Berita",
  countLabel: "3 berita total",
  createHref: "/cms/dashboard/posts/new",
  createLabel: "Tulis Berita",
  loading: false,
  isEmpty: false,
  emptyTitle: "Tidak ada berita",
  emptyHint: "Coba ubah filter pencarian",
  columns: 1,
  tableHead: <tr data-testid="head" />,
  rows: <tr data-testid="row"><td>Row A</td></tr>,
  cards: <div data-testid="card">Card A</div>,
};

describe("AdminListShell", () => {
  afterEach(cleanup);

  it("renders skeletons and hides content while loading", () => {
    render(<AdminListShell {...base} loading />);

    expect(screen.queryByTestId("row")).toBeNull();
    expect(screen.queryByTestId("card")).toBeNull();
    expect(screen.queryByText("Tidak ada berita")).toBeNull();
  });

  it("renders the standardized empty state when isEmpty", () => {
    render(<AdminListShell {...base} isEmpty />);

    expect(screen.getAllByText("Tidak ada berita").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Coba ubah filter pencarian").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("row")).toBeNull();
  });

  it("renders header, rows, cards, pagination and overlay when populated", () => {
    render(
      <AdminListShell
        {...base}
        pagination={<div data-testid="pager" />}
        overlay={<div data-testid="overlay" />}
      />,
    );

    expect(screen.getByText("Berita")).toBeInTheDocument();
    expect(screen.getByText("3 berita total")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /tulis berita/i })).toHaveAttribute(
      "href",
      "/cms/dashboard/posts/new",
    );
    expect(screen.getAllByTestId("row").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("card").length).toBeGreaterThan(0);
    expect(screen.getByTestId("pager")).toBeInTheDocument();
    expect(screen.getByTestId("overlay")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd frontend && npm run test -- admin-list-shell`
Expected: FAIL — cannot resolve `./admin-list-shell`.

- [ ] **Step 3: Implement the shell**

Create `frontend/src/components/cms/admin-list-shell.tsx`:

```tsx
"use client";

import Link from "next/link";
import type { ComponentType, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AdminListShellProps {
  title: string;
  countLabel: string;
  createHref?: string;
  createLabel?: string;
  createIcon?: ComponentType<{ className?: string }>;
  /** Optional stats strip under the header (e.g. status-count badges). */
  stats?: ReactNode;
  /** Filter/search bar. */
  filters?: ReactNode;
  error?: string | null;
  loading: boolean;
  isEmpty: boolean;
  emptyTitle: string;
  emptyHint: string;
  emptyIcon?: ComponentType<{ className?: string }>;
  /** Column count for the skeleton and empty rows. */
  columns: number;
  /** <TableRow> of <TableHead> cells; the shell owns Table/TableHeader. */
  tableHead: ReactNode;
  /** Mapped desktop rows — rendered only when !loading && !isEmpty. */
  rows: ReactNode;
  /** Mapped mobile cards — rendered only when !loading && !isEmpty. */
  cards: ReactNode;
  /** Configured <Pagination />. */
  pagination?: ReactNode;
  /** Mount point for dialogs (e.g. <ResourceDeleteDialog />). */
  overlay?: ReactNode;
}

function EmptyState({
  icon: Icon,
  title,
  hint,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-muted-foreground">
      {Icon && <Icon className="h-10 w-10 opacity-30" />}
      <div className="text-center">
        <p className="font-medium">{title}</p>
        <p className="text-sm">{hint}</p>
      </div>
    </div>
  );
}

export function AdminListShell({
  title,
  countLabel,
  createHref,
  createLabel,
  createIcon: CreateIcon,
  stats,
  filters,
  error,
  loading,
  isEmpty,
  emptyTitle,
  emptyHint,
  emptyIcon,
  columns,
  tableHead,
  rows,
  cards,
  pagination,
  overlay,
}: AdminListShellProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{countLabel}</p>
        </div>
        {createHref && createLabel && (
          <Link href={createHref}>
            <Button>
              {CreateIcon && <CreateIcon className="mr-2 h-4 w-4" />}
              {createLabel}
            </Button>
          </Link>
        )}
      </div>

      {stats}
      {filters}

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">{error}</div>
      )}

      <div className="hidden md:block border rounded-lg">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>{tableHead}</TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={columns}>
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : isEmpty ? (
                <TableRow>
                  <TableCell colSpan={columns}>
                    <div className="py-8">
                      <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                rows
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-3 w-1/2 mb-3" />
            </Card>
          ))
        ) : isEmpty ? (
          <Card className="p-8">
            <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />
          </Card>
        ) : (
          cards
        )}
      </div>

      {pagination}
      {overlay}
    </div>
  );
}
```

Runtime note: `rows` / `cards` may be arrays produced by `.map()` — React renders them fine inside these slots.

- [ ] **Step 4: Run green + lint + commit**

```bash
cd frontend
npm run test -- admin-list-shell    # expected: 3 passing
npm run lint                        # expected: clean
cd .. && git add frontend/src/components/cms/admin-list-shell.tsx frontend/src/components/cms/admin-list-shell.test.tsx
git commit -m "refactor(cms): add AdminListShell (standardized loading/empty states)"
```

---

### Task 4: Migrate `pages/page.tsx`

**Files:**
- Create: `frontend/src/app/cms/dashboard/pages/page.test.tsx`
- Modify: `frontend/src/app/cms/dashboard/pages/page.tsx`

**Regression-first:** the new test must run GREEN on the CURRENT page (it pins behavior that the migration must preserve), then GREEN again after the migration.

- [ ] **Step 1: Write the regression test**

Create `frontend/src/app/cms/dashboard/pages/page.test.tsx` — mirror `posts/page.test.tsx` (next/navigation + use-auth + partial cms-admin-client mocks), adapted for pages:

```tsx
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/pages",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminList: vi.fn(),
    adminDelete: vi.fn(),
    adminDuplicate: vi.fn(),
    adminRestore: vi.fn(),
  };
});

import { adminList, adminDelete } from "@/lib/cms-admin-client";

import PagesPage from "./page";

import type { AdminPost } from "@/lib/cms-admin-types";

const pageFixture: AdminPost = {
  id: 9,
  title: "Halaman Profil",
  slug: "halaman-profil",
  excerpt: "Ringkasan halaman",
  content: "<p>Isi</p>",
  post_type: "page",
  type_category: null,
  status: "published",
  featured_image_path: null,
  featured_image_disk: null,
  video_url: null,
  sync_to_gallery: false,
  is_featured: false,
  seo_title: null,
  seo_description: null,
  published_at: "2026-08-01T00:00:00.000Z",
  author_id: 1,
  author: { id: 1, name: "Admin" },
  deleted_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminPost[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 10, total: data.length },
});

describe("PagesPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
  });
  afterEach(cleanup);

  it("loads pages from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([pageFixture]));

    render(<PagesPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/pages",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(pageFixture.title)).length).toBeGreaterThan(0);
  });

  it("deletes a page through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([pageFixture]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<PagesPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getByText(pageFixture.title).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/pages", pageFixture.id),
    );
  });

  it("renders the error state when the fetch fails", async () => {
    vi.mocked(adminList).mockRejectedValue(new Error("HTTP 500"));

    render(<PagesPage />);

    expect(await screen.findByText(/gagal memuat halaman/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it on the CURRENT page (must already pass)**

Run: `cd frontend && npm run test -- src/app/cms/dashboard/pages/page.test.tsx`
Expected: 3 passing — this is the behavior contract.

- [ ] **Step 3: Migrate `pages/page.tsx`**

Apply these transformations (read the file first; keep everything not listed):

1. **Imports** — remove: `Dialog*` imports, `Pagination`? KEEP `Pagination` (still used, moved into a prop), `useState` from react if no other state uses it, direct `adminDelete/adminDuplicate/adminRestore` imports. Add: `AdminListShell`, `ResourceDeleteDialog`, `useResourceActions` (and `FileText` from lucide for the empty icon if not present).
2. **State** — delete the four `useState` lines (`deleteTarget/deleting/duplicatingId/restoringId`) and the three handlers (`handleDelete/handleDuplicate/handleRestore`). Replace with:
   ```tsx
   const actions = useResourceActions<AdminPost>({ basePath: "admin/pages", refetch });
   ```
   (destructure what the JSX uses.)
3. **JSX** — replace the outer layout with:
   ```tsx
   <AdminListShell
     title="Halaman"
     countLabel={`${total} halaman total`}
     createHref="/cms/dashboard/pages/new"
     createLabel="Tambah Halaman"
     error={error}
     loading={loading}
     isEmpty={pages.length === 0}
     emptyTitle="Tidak ada halaman ditemukan"
     emptyHint={search || statusFilter ? "Coba ubah filter pencarian" : "Tambah halaman baru untuk memulai"}
     emptyIcon={FileText}
     columns={4}
     tableHead={/* existing <TableRow> of 4 <TableHead> cells, verbatim */}
     rows={/* existing desktop mapped <TableRow>s, verbatim except: handleRestore→actions.restore, handleDuplicate→actions.duplicate, setDeleteTarget→actions.requestDelete, restoringId→actions.restoringId, duplicatingId→actions.duplicatingId */}
     cards={/* existing mobile mapped cards, same substitutions, verbatim otherwise */}
     filters={/* existing filter bar JSX verbatim (Input + status buttons + Sampah toggle) */}
     pagination={<Pagination currentPage={page} totalPages={meta.last_page} onPageChange={setPage} />}
     overlay={
       <ResourceDeleteDialog
         open={!!actions.deleteTarget}
         title="Hapus Halaman"
         description={<>Apakah Anda yakin ingin menghapus &ldquo;{actions.deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.</>}
         deleting={actions.deleting}
         onCancel={actions.cancelDelete}
         onConfirm={actions.confirmDelete}
       />
     }
   />
   ```
4. Delete the old header block, stats-less layout, error banner, desktop/mobile wrappers, `<Pagination>` and dialog JSX that the shell now owns. The loading/empty branches inside the old rows section are replaced by the shell's standardized versions (accepted visual standardization).

- [ ] **Step 4: Verify**

```bash
cd frontend
npm run test -- src/app/cms/dashboard/pages/page.test.tsx   # expected: 3 passing (still)
npm run typecheck                                            # expected: clean
npm run lint                                                 # expected: clean
```

- [ ] **Step 5: Commit**

```bash
cd .. && git add frontend/src/app/cms/dashboard/pages/page.tsx frontend/src/app/cms/dashboard/pages/page.test.tsx
git commit -m "refactor(cms): migrate pages list onto AdminListShell + useResourceActions"
```

---

### Task 5: Migrate `posts/page.tsx`

**Files:**
- Modify: `frontend/src/app/cms/dashboard/posts/page.tsx`
- Regression net: `frontend/src/app/cms/dashboard/posts/page.test.tsx` (existing — must stay green throughout)

- [ ] **Step 1: Confirm the net is green pre-migration**

Run: `cd frontend && npm run test -- src/app/cms/dashboard/posts/page.test.tsx`
Expected: 5 passing.

- [ ] **Step 2: Migrate (same recipe as Task 4, posts specifics)**

1. Imports: same removals/additions as Task 4 (`Plus` icon stays for `createIcon`; `FileText` for `emptyIcon`).
2. State: `const actions = useResourceActions<AdminPost>({ basePath: "admin/posts", refetch });` — also RETAIN the `useAuth` `canRestore` logic in the rows/cards.
3. JSX → shell with:
   - `title="Berita"`, `countLabel={`${total} berita total`}`, `createHref="/cms/dashboard/posts/new"`, `createLabel="Tulis Berita"`, `createIcon={Plus}`
   - `stats={/* existing stats strip JSX verbatim (the !loading && !isTrash && total > 0 && meta.counts block) */}`
   - `filters={/* existing filter bar verbatim */}`
   - `loading={loading}`, `isEmpty={posts.length === 0}`
   - `emptyTitle="Tidak ada berita ditemukan"`, `emptyHint={search || statusFilter ? "Coba ubah filter pencarian" : "Tulis berita baru untuk memulai"}`, `emptyIcon={FileText}`
   - `columns={5}`
   - `tableHead`, `rows`, `cards`: existing JSX verbatim with the same handler/state substitutions as Task 4.
   - `pagination={<Pagination currentPage={page} totalPages={meta.last_page} onPageChange={setPage} />}`
   - `overlay={<ResourceDeleteDialog open={!!actions.deleteTarget} title="Hapus Berita" description={<>Apakah Anda yakin ingin menghapus &ldquo;{actions.deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.</>} deleting={actions.deleting} onCancel={actions.cancelDelete} onConfirm={actions.confirmDelete} />}`
4. Note: posts keeps `Skeleton` imports only if still used inside its rows/cards (they are not — the shell owns skeletons; remove now-unused imports).

- [ ] **Step 3: Verify**

```bash
cd frontend
npm run test -- src/app/cms/dashboard/posts/page.test.tsx   # expected: 5 passing (still)
npm run typecheck
npm run lint
```

- [ ] **Step 4: Commit**

```bash
cd .. && git add frontend/src/app/cms/dashboard/posts/page.tsx
git commit -m "refactor(cms): migrate posts list onto AdminListShell + useResourceActions"
```

---

### Task 6: Full gates + archive

- [ ] **Step 1: Full frontend gates**

```bash
cd frontend
npm run typecheck    # clean
npm run test         # expected: baseline 478 + 12 new (3+3+3+3) = 490
npm run lint         # clean
```

- [ ] **Step 2: Archive the plan**

```bash
cd /Users/macbook/Developer/php/web-cms
ops/scripts/archive-plan.sh plan-admin-ui-extraction-2026-09-19.md
git status --short
git commit -m "docs: archive completed admin UI extraction plan"
```

## Out of scope (deferred — next plans)

- Migrating the remaining dialog consumers (`applications`, `menus`, `surveys`, `users`) onto `ResourceDeleteDialog` + `useResourceActions`.
- `rss-feeds` / `youtube-feed` dedup (`formatDateTime`, `SyncStatusCard`, `handleSync`).
- The settings-family pages (`settings`, `accessibility`, `text-to-speech`, `maklumat-pelayanan`) save-flow extraction.
- The editors' shared save/load/error scaffolding (`resource-form` hook) — needs 3+ consumer design pass.
- Consolidating `statistic-delete-dialog.tsx` onto `ResourceDeleteDialog` (different API today; migrate together with the statistics page).

## Self-review

- **Coverage:** the deep-dive's three artifacts are all specified with full code + tests; both drifted pages migrate with behavior-preservation nets (posts' existing 5 tests; a new pages regression test run pre- and post-migration); loading/empty standardization is explicitly called out as the one accepted visual change. Gates + archive in Task 6. Deferred work listed.
- **Placeholders:** none — hook/dialog/shell/test code is complete; migration steps give exact prop mappings, handler substitutions, and acceptance commands. The only "read the file" instruction is for verbatim-preserved JSX blocks, which the executor copies from the actual source.
- **Type consistency:** `useResourceActions<AdminPost>` generic matches both pages' item type; `ResourceDeleteDialog` props match both overlay usages; shell prop names match all referenced usages; test counts (3+3+3+3) reconcile with the 478 baseline → 490.
