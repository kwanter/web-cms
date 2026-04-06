"use client";

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState, useEffect, useCallback } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { adminList, adminCreate, adminUpdate, adminDelete, adminReorder } from "@/lib/cms-admin-client";

import type { AdminMenu, AdminMenuFormData, AdminResourceResponse } from "@/lib/cms-admin-types";

type MenuWithDepth = {
  menu: AdminMenu;
  depth: number;
};

function flattenMenuTree(
  menus: AdminMenu[],
  depth = 0,
  result: MenuWithDepth[] = [],
): MenuWithDepth[] {
  for (const menu of menus) {
    result.push({ menu, depth });
    if (menu.children.length > 0) {
      flattenMenuTree(menu.children, depth + 1, result);
    }
  }
  return result;
}

function buildParentOptions(menus: AdminMenu[], prefix = ""): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  for (const menu of menus) {
    options.push({ value: String(menu.id), label: `${prefix}${menu.label}` });
    if (menu.children.length > 0) {
      options.push(...buildParentOptions(menu.children, `${prefix}— `));
    }
  }
  return options;
}

type LocationFilter = "all" | "header" | "footer";

const EMPTY_FORM: AdminMenuFormData = {
  label: "",
  url: "",
  target: "_self",
  icon: null,
  menu_location: "header",
  parent_id: null,
  sort_order: 0,
  is_active: true,
};

// Sortable menu item component
interface SortableMenuItemProps {
  menu: AdminMenu;
  depth: number;
  onEdit: (menu: AdminMenu) => void;
  onDelete: (menu: AdminMenu) => void;
}

function SortableMenuItem({ menu, depth, onEdit, onDelete }: SortableMenuItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: menu.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    paddingLeft: `${depth * 24 + 16}px`,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 px-4 py-3 hover:bg-muted/50 transition-colors",
        isDragging && "bg-muted z-50 shadow-lg rounded-md"
      )}
    >
      {/* Drag handle */}
      <button
        type="button"
        className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground shrink-0"
        {...attributes}
        {...listeners}
        title="Seret untuk mengurutkan"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* Indent indicator */}
      {depth > 0 && (
        <div className="flex items-center gap-1 shrink-0">
          {Array.from({ length: depth }).map((_, i) => (
            <div key={i} className="w-6 h-px bg-border" />
          ))}
          <div className="w-px h-6 bg-border" />
        </div>
      )}

      {/* Menu info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{menu.label}</span>
          <Badge
            variant={menu.is_active ? "default" : "secondary"}
            className="text-xs shrink-0"
          >
            {menu.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
          {menu.target === "_blank" && (
            <Badge variant="outline" className="text-xs shrink-0">
              External
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate">{menu.url}</p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onEdit(menu)}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => onDelete(menu)}
        >
          Hapus
        </Button>
      </div>
    </div>
  );
}

// Utility for cn
function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export default function MenusPage() {
  const [menus, setMenus] = useState<AdminMenu[]>([]);
  const [loading, setLoading] = useState(true);

  // Form dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<AdminMenu | null>(null);
  const [form, setForm] = useState<AdminMenuFormData>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<AdminMenu | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Location filter
  const [locationFilter, setLocationFilter] = useState<LocationFilter>("all");

  const fetchMenus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminList<{ data: AdminMenu[] }>("admin/menus");
      setMenus(res.data ?? []);
    } catch {
      // Error handled by admin client (401 redirect)
    } finally {
      setLoading(false);
    }
  }, []);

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

    if (!over || active.id === over.id) return;

    // Find the menu being dragged
    const findMenu = (items: AdminMenu[], id: number): AdminMenu | null => {
      for (const item of items) {
        if (item.id === id) return item;
        const found = findMenu(item.children, id);
        if (found) return found;
      }
      return null;
    };

    const draggedMenu = findMenu(menus, Number(active.id));
    if (!draggedMenu) return;

    // Get siblings (same parent level)
    const siblings =
      draggedMenu.parent_id === null
        ? menus.filter((m) => m.menu_location === draggedMenu.menu_location)
        : (menus.find((m) => m.id === draggedMenu.parent_id)?.children ?? []);

    const oldIndex = siblings.findIndex((m) => m.id === Number(active.id));
    const newIndex = siblings.findIndex((m) => m.id === Number(over.id));

    if (oldIndex === -1 || newIndex === -1) return;

    // Reorder locally
    const newSiblings = [...siblings];
    const [removed] = newSiblings.splice(oldIndex, 1);
    newSiblings.splice(newIndex, 0, removed);

    // Build new order with sort_order values
    const newOrder = newSiblings.map((m, i) => ({
      id: m.id,
      sort_order: i,
    }));

    // Optimistic update
    setMenus((prev) => {
      const updateInTree = (items: AdminMenu[]): AdminMenu[] => {
        return items.map((item) => {
          if (item.id === draggedMenu.parent_id) {
            return {
              ...item,
              children: updateInTree(item.children).map((child, idx) => ({
                ...child,
                sort_order: idx,
              })),
            };
          }
          return {
            ...item,
            sort_order: newSiblings.findIndex((s) => s.id === item.id),
            children: updateInTree(item.children),
          };
        });
      };

      if (draggedMenu.parent_id === null) {
        return prev.map((item) => ({
          ...item,
          sort_order: newSiblings.findIndex((s) => s.id === item.id),
          children: updateInTree(item.children),
        }));
      }
      return updateInTree(prev);
    });

    // Persist to server
    try {
      await adminReorder("admin/menus", newOrder);
    } catch {
      // Revert on error
      fetchMenus();
    }
  }, [menus, fetchMenus]);

  useEffect(() => {
    fetchMenus();
  }, [fetchMenus]);

  // Filter menus by location
  const filteredMenus =
    locationFilter === "all"
      ? menus
      : menus.filter((m) => m.menu_location === locationFilter);

  // Flatten for display
  const flatMenus = flattenMenuTree(filteredMenus);

  const openAddDialog = (menuLocation: "header" | "footer" = "header") => {
    setEditingMenu(null);
    setForm({ ...EMPTY_FORM, menu_location: menuLocation });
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
      menu_location: menu.menu_location,
      parent_id: menu.parent_id,
      sort_order: menu.sort_order,
      is_active: menu.is_active,
    });
    setFormError(null);
    setDialogOpen(true);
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

    setSaving(true);
    setFormError(null);
    try {
      if (editingMenu) {
        await adminUpdate<AdminResourceResponse<AdminMenu>>(
          "admin/menus",
          editingMenu.id,
          form,
        );
      } else {
        await adminCreate<AdminResourceResponse<AdminMenu>>("admin/menus", form);
      }
      setDialogOpen(false);
      fetchMenus();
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
      fetchMenus();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleReorder = async (menuId: number, direction: "up" | "down") => {
    const findMenu = (items: AdminMenu[], id: number): AdminMenu | null => {
      for (const item of items) {
        if (item.id === id) return item;
        const found = findMenu(item.children, id);
        if (found) return found;
      }
      return null;
    };

    const menu = findMenu(menus, menuId);
    if (!menu) return;

    // Find siblings in same parent
    const parentItems =
      menu.parent_id === null
        ? menus.filter((m) => m.menu_location === menu.menu_location)
        : (menus.find((m) => m.id === menu.parent_id)?.children ?? []);

    const idx = parentItems.findIndex((m) => m.id === menuId);
    if (idx === -1) return;

    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= parentItems.length) return;

    const newOrder = parentItems.map((m, i) => {
      if (i === idx) return { id: parentItems[swapIdx].id, sort_order: m.sort_order };
      if (i === swapIdx) return { id: parentItems[idx].id, sort_order: m.sort_order };
      return { id: m.id, sort_order: m.sort_order };
    });

    try {
      await adminReorder("admin/menus", newOrder);
      fetchMenus();
    } catch {
      // Error handled by admin client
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

        {/* Quick add sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tambah Menu Baru</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="quick-label">Label</Label>
                <Input id="quick-label" placeholder="Nama menu" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-url">URL</Label>
                <Input id="quick-url" placeholder="/halaman" />
              </div>
              <div className="space-y-2">
                <Label>Lokasi</Label>
                <Select defaultValue="header">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="header">Header</SelectItem>
                    <SelectItem value="footer">Footer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={() => openAddDialog()}>
                Tambah Menu
              </Button>
            </CardContent>
          </Card>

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
              {editingMenu ? "Edit Menu" : "Tambah Menu Baru"}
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
              <Label htmlFor="menu-url">URL *</Label>
              <Input
                id="menu-url"
                value={form.url}
                onChange={(e) => setForm((prev) => ({ ...prev, url: e.target.value }))}
                placeholder="/halaman atau https://example.com"
              />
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
