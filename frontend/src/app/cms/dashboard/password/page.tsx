"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { changePassword } from "@/lib/cms-admin-client";

export default function PasswordPage() {
  const { clearAuthState } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmation) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    setSubmitting(true);
    try {
      await changePassword({
        password,
        password_confirmation: confirmation,
      });
      clearAuthState();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal mengubah password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">Ubah Password</h1>
        <p className="text-sm text-muted-foreground">
          Setelah password diubah, semua sesi browser akan keluar dan Anda perlu login kembali.
        </p>
      </header>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="new-password">Password baru</Label>
          <Input
            id="new-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            disabled={submitting}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password-confirmation">Konfirmasi password baru</Label>
          <Input
            id="password-confirmation"
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            disabled={submitting}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" disabled={submitting}>
          {submitting ? "Memproses..." : "Ubah Password"}
        </Button>
      </form>
    </section>
  );
}
