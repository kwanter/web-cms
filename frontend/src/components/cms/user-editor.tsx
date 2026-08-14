"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";


import { useFormDirty } from "@/components/cms/editor-dirty";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminCreate, adminShow, adminUpdate } from "@/lib/cms-admin-client";

import type { AdminUser, AdminUserFormData, AdminResourceResponse, UserRole } from "@/lib/cms-admin-types";

type UserEditorProps = { userId?: number };

export default function UserEditor({ userId }: UserEditorProps) {
  const router = useRouter();
  const isEditing = !!userId;
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminUserFormData>({
    nip: "",
    name: "",
    role: "staff_humas",
    password: "",
    is_active: true,
  });

  useFormDirty(form, isEditing ? !loading : true);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminUser>>("admin/users", userId)
      .then((res) => {
        const u = res.data;
        setForm({ nip: u.nip, name: u.name, role: u.role, password: "", is_active: u.is_active ?? true });
      })
      .catch(() => setError("Gagal memuat pengguna"))
      .finally(() => setLoading(false));
  }, [userId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form };
      if (isEditing && !payload.password) delete payload.password;
      if (isEditing) await adminUpdate("admin/users", userId!, payload);
      else await adminCreate("admin/users", payload);
      router.push("/cms/dashboard/users");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="h-64 w-full bg-muted animate-pulse rounded" />;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">{isEditing ? "Edit Pengguna" : "Tambah Pengguna"}</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push("/cms/dashboard/users")}>Batal</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button>
        </div>
      </div>

      {error && (
        <Card className="border-destructive"><CardContent className="pt-6"><p className="text-destructive text-sm">{error}</p></CardContent></Card>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-2">
            <Label htmlFor="nip">NIP</Label>
            <Input id="nip" value={form.nip} onChange={(e) => setForm((p) => ({ ...p, nip: e.target.value }))} placeholder="Nomor Induk Pegawai" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Nama</Label>
            <Input id="name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Nama lengkap" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{isEditing ? "Password (kosongkan jika tidak diubah)" : "Password"}</Label>
            <Input id="password" type="password" value={form.password ?? ""} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} placeholder={isEditing ? "Kosongkan jika tidak diubah" : "Minimal 8 karakter"} />
          </div>
          <div className="space-y-2">
            <Label>Peran</Label>
            <Select value={form.role} onValueChange={(val) => setForm((p) => ({ ...p, role: val as UserRole }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin_it">Admin IT</SelectItem>
                <SelectItem value="staff_humas">Staff Humas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="is_active">Aktif</Label>
            <button
              id="is_active" type="button"
              onClick={() => setForm((p) => ({ ...p, is_active: !p.is_active }))}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.is_active ? "bg-primary" : "bg-muted"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.is_active ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
