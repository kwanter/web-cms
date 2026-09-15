"use client";

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { SortableMenuItem } from "@/components/cms/menu-sortable-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { adminList, adminCreate, adminUpdate, adminDelete, adminReorder } from "@/lib/cms-admin-client";
import { normalizeMenuTree, findMenuInTree, getSiblings } from "@/lib/menu-reorder";
import { buildPagePickerOptions, buildParentOptions, EMPTY_MENU_FORM, flattenMenuTree, pageHref, type LocationFilter, type MenuWithDepth } from "@/lib/menu-utils";
import { cn } from "@/lib/utils";

import type { AdminMenu, AdminMenuFormData, AdminPaginatedResponse, AdminPost, AdminResourceResponse } from "@/lib/cms-admin-types";

export default function MenusPage() {
  // Form dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<AdminMenu | null>(null);
  const [form, setForm] = useState<AdminMenuFormData>(EMPTY_MENU_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Halaman picker state (warmed on mount; retryable after a failure)
  const [linkedPages, setLinkedPages] = useState<AdminPost[]>([]);
  const [pagesLoading, setPagesLoading] = useState(false);
  const [pagesError, setPagesError] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<AdminMenu | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Location filter
  const [locationFilter, setLocationFilter] = useState<LocationFilter>("all");
  const { data: menuData, loading, refresh } = useAdminResource<AdminMenu[]>(
    async () =>
      normalizeMenuTree(
        (await adminList<{ data: AdminMenu[] }>("admin/menus")).data ?? [],
      ),
    [],
  );
  const menus = useMemo(() => menuData ?? [], [menuData]);

  // Halaman list for the picker: warmed on page mount so it is usually
  // loaded before the admin opens the dialog. Seq guard drops stale
  // responses when a retry supersedes an in-flight request.
  const fetchSeq = useRef(0);
  const fetchLinkedPages = useCallback(() => {
    const seq = ++fetchSeq.current;
    setPagesLoading(true);
    setPagesError(false);
    adminList<AdminPaginatedResponse<AdminPost>>("admin/pages", {
      per_page: 100,
    })
      .then((res) => {
        if (fetchSeq.current === seq) setLinkedPages(res.data ?? []);
      })
      .catch(() => {
        if (fetchSeq.current === seq) setPagesError(true);
      })
      .finally(() => {
        if (fetchSeq.current === seq) setPagesLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchLinkedPages();
  }, [fetchLinkedPages]);

  const pagePickerOptions = useMemo(() => {
    const options = buildPagePickerOptions(linkedPages);
    const linked = form.linked_post_id;
    if (linked && !options.some((opt) => opt.value === String(linked))) {
      // Linked page is unpublished/deleted but still referenced — keep it visible.
      options.unshift({ value: String(linked), label: `Halaman #${linked}` });
    }
    return options;
  }, [linkedPages, form.linked_post_id]);

  const linkedPage = useMemo(
    () => linkedPages.find((p) => p.id === form.linked_post_id) ?? null,
    [linkedPages, form.linked_post_id],
  );

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end
  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) {
      console.warn("[menu reorder] aborted — over is null (no collision detected)");
      return;
    }
    if (active.id === over.id) return;

    const draggedMenu = findMenuInTree(menus, Number(active.id));
    if (!draggedMenu) {
      console.warn("[menu reorder] draggedMenu not found in tree", { activeId: active.id });
      return;
    }

    const siblings = getSiblings(menus, draggedMenu);
    const oldIndex = siblings.findIndex((m) => m.id === Number(active.id));
    const newIndex = siblings.findIndex((m) => m.id === Number(over.id));
    if (oldIndex === -1 || newIndex === -1) {
      console.warn("[menu reorder] over is not a sibling", {
        activeId: active.id,
        overId: over.id,
        draggedParent: draggedMenu.parent_id,
        siblings: siblings.map((s) => s.id),
      });
      return;
    }

    const newSiblings = [...siblings];
    const [removed] = newSiblings.splice(oldIndex, 1);
    newSiblings.splice(newIndex, 0, removed);
    const newOrder = newSiblings.map((m, i) => ({
      id: m.id,
      sort_order: i,
      parent_id: m.parent_id,
    }));

    try {
      await adminReorder("admin/menus", newOrder);
      refresh();
    } catch (err) {
      console.error("[menu reorder] API call failed", err);
      toast.error("Gagal mengurutkan menu. Periksa konsol untuk detail.");
    }
  }, [menus, refresh]);

  // Filter menus by location
  const filteredMenus =
    locationFilter === "all"
      ? menus
      : menus.filter((m) => m.menu_location === locationFilter);

  // Flatten for display
  const flatMenus = flattenMenuTree(filteredMenus);
  // flattenMenuTree depths are 0-based: depth 2 = third nesting level.
  const deepestLevel = flatMenus.reduce((max, { depth }) => Math.max(max, depth), 0);
  const showDepthHint = deepestLevel >= 2;

  const openAddDialog = (menuLocation: "header" | "footer" = "header") => {
    setEditingMenu(null);
    setForm({ ...EMPTY_MENU_FORM, menu_location: menuLocation });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (menu: AdminMenu) => {
    setEditingMenu(menu);
    setForm({
      label: menu.label,
      url: menu.url,
      target: menu.target ?? "_self",
      icon: menu.icon,
      link_type: menu.link_type,
      linked_post_id: menu.linked_post_id,
      menu_location: menu.menu_location,
      parent_id: menu.parent_id,
      sort_order: menu.sort_order,
      is_active: menu.is_active,
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSelectLinkedPage = (value: string) => {
    if (value === "none") {
      setForm((prev) => ({ ...prev, link_type: null, linked_post_id: null }));
      return;
    }
    const page = linkedPages.find((p) => String(p.id) === value);
    if (!page) return;
    setForm((prev) => ({
      ...prev,
      url: pageHref(page.slug),
      link_type: "page",
      linked_post_id: page.id,
    }));
  };

  const handleSave = async () => {
    if (!form.label.trim()) {
      setFormError("Label harus diisi");
      return;
    }
    if (!form.url.trim()) {
      setFormError("URL harus diisi");
      return;
    }

    // Normalize: prepend / if user omitted protocol or leading slash.
    // Fragment self-links (#, #section) pass through verbatim.
    const trimmed = form.url.trim();
    const normalizedUrl = trimmed.startsWith("#")
      ? trimmed
      : /^(https?:\/\/|\/)/.test(trimmed)
        ? trimmed
        : `/${trimmed}`;

    const payload = { ...form, url: normalizedUrl };

    setSaving(true);
    setFormError(null);
    try {
      if (editingMenu) {
        await adminUpdate<AdminResourceResponse<AdminMenu>>(
          "admin/menus",
          editingMenu.id,
          payload,
        );
      } else {
        await adminCreate<AdminResourceResponse<AdminMenu>>("admin/menus", payload);
      }
      setDialogOpen(false);
      refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/menus", deleteTarget.id);
      setDeleteTarget(null);
      refresh();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };


  const parentOptions = buildParentOptions(menus);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Menu</h1>
          <p className="text-sm text-muted-foreground">
            Kelola navigasi menu header dan footer
          </p>
        </div>
        <div className="flex gap-2">
          <Select
            value={locationFilter}
            onValueChange={(v) => setLocationFilter(v as LocationFilter)}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua</SelectItem>
              <SelectItem value="header">Header</SelectItem>
              <SelectItem value="footer">Footer</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => openAddDialog("header")}>+ Menu Header</Button>
          <Button variant="outline" onClick={() => openAddDialog("footer")}>
            + Menu Footer
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Tree view */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Struktur Menu</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {showDepthHint && (
              <p className="mx-4 mt-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Ada sub-menu hingga level {deepestLevel + 1}. Navigasi situs hanya menampilkan
                2 level — level lebih dalam diratakan ke panel induknya. Pertimbangkan
                memindahkan item ke level 2.
              </p>
            )}
            {loading ? (
              <div className="p-6 space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-10 bg-muted animate-pulse rounded" />
                ))}
              </div>
            ) : flatMenus.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">
                {locationFilter === "all"
                  ? "Belum ada menu. Tambahkan menu baru."
                  : `Tidak ada menu ${locationFilter === "header" ? "header" : "footer"}.`}
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={flatMenus.map((m) => m.menu.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="divide-y">
                    {flatMenus.map(({ menu, depth }) => (
                      <SortableMenuItem
                        key={menu.id}
                        menu={menu}
                        depth={depth}
                        onEdit={openEditDialog}
                        onDelete={setDeleteTarget}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </CardContent>
        </Card>
        {/* Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Statistik</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total Menu</span>
                <span className="font-medium">{menus.length}</span>
              </div>
              <Separator />
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Header</span>
                <span className="font-medium">
                  {menus.filter((m) => m.menu_location === "header").length}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Footer</span>
                <span className="font-medium">
                  {menus.filter((m) => m.menu_location === "footer").length}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingMenu
                ? "Edit Menu"
                : form.menu_location === "footer"
                  ? "Tambah Menu Footer"
                  : "Tambah Menu Header"}
            </DialogTitle>
            <DialogDescription>
              {editingMenu
                ? `Mengedit menu "${editingMenu.label}"`
                : "Tambahkan menu navigasi baru"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {formError && (
              <div className="text-sm text-destructive bg-destructive/10 p-3 rounded">
                {formError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="menu-label">Label *</Label>
              <Input
                id="menu-label"
                value={form.label}
                onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                placeholder="Nama menu yang ditampilkan"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="menu-linked-page">Tautan dari Halaman</Label>
              <Select
                value={form.linked_post_id ? String(form.linked_post_id) : "none"}
                onValueChange={handleSelectLinkedPage}
              >
                <SelectTrigger id="menu-linked-page">
                  <SelectValue placeholder="Pilih halaman (opsional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">URL manual</SelectItem>
                  {pagesLoading && linkedPages.length === 0 ? (
                    <SelectItem value="loading" disabled>
                      Memuat halaman…
                    </SelectItem>
                  ) : pagesError && pagePickerOptions.length === 0 ? (
                    <SelectItem value="error" disabled>
                      Gagal memuat daftar halaman.
                    </SelectItem>
                  ) : (
                    pagePickerOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {pagesError ? (
                <p className="text-xs text-destructive">
                  Gagal memuat daftar halaman.{" "}
                  <button
                    type="button"
                    className="underline underline-offset-2 disabled:opacity-50"
                    disabled={pagesLoading}
                    onClick={fetchLinkedPages}
                  >
                    Coba lagi
                  </button>
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Pilih halaman yang sudah ada — URL terisi otomatis.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="menu-url">URL *</Label>
              <Input
                id="menu-url"
                value={form.url}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    url: e.target.value,
                    // Manual URL edit wins over the linked halaman.
                    link_type: null,
                    linked_post_id: null,
                  }))
                }
                placeholder="/halaman atau https://example.com"
              />
              {linkedPage && (
                <p className="text-xs text-muted-foreground">
                  Terhubung ke halaman &ldquo;{linkedPage.title}&rdquo;. Mengubah URL akan melepas tautan.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="menu-location">Lokasi</Label>
                <Select
                  value={form.menu_location}
                  onValueChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      menu_location: v as "header" | "footer",
                      parent_id: null,
                    }))
                  }
                >
                  <SelectTrigger id="menu-location">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="header">Header</SelectItem>
                    <SelectItem value="footer">Footer</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="menu-target">Target</Label>
                <Select
                  value={form.target ?? "_self"}
                  onValueChange={(v) =>
                    setForm((prev) => ({ ...prev, target: v }))
                  }
                >
                  <SelectTrigger id="menu-target">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_self">Jendela Sama</SelectItem>
                    <SelectItem value="_blank">Jendela Baru</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="menu-parent">Menu Induk</Label>
              <Select
                value={form.parent_id ? String(form.parent_id) : "none"}
                onValueChange={(v) =>
                  setForm((prev) => ({
                    ...prev,
                    parent_id: v === "none" ? null : Number(v),
                  }))
                }
              >
                <SelectTrigger id="menu-parent">
                  <SelectValue placeholder="Tidak ada (menu utama)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Tidak ada (menu utama)</SelectItem>
                  {parentOptions
                    .filter((opt) => {
                      // Can't be parent of itself
                      if (editingMenu && opt.value === String(editingMenu.id)) return false;
                      // Only show menus of same location
                      return true;
                    })
                    .map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="menu-icon">Icon (opsional)</Label>
              <Input
                id="menu-icon"
                value={form.icon ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, icon: e.target.value || null }))
                }
                placeholder="Nama icon Lucide (mis: home)"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="menu-active"
                checked={form.is_active}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                }
                className="h-4 w-4 rounded border-input"
              />
              <Label htmlFor="menu-active" className="font-normal cursor-pointer">
                Menu aktif (ditampilkan di website)
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Menyimpan..." : editingMenu ? "Simpan" : "Tambah"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Menu</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus menu &ldquo;{deleteTarget?.label}&rdquo;?
              {deleteTarget && deleteTarget.children.length > 0 && (
                <span className="block mt-2 text-destructive">
                  Perhatian: Menu ini memiliki {deleteTarget.children.length} submenu yang
                  juga akan dihapus.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
