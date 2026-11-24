"use client";

import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { changePassword } from "@/lib/cms-admin-client";

const STRENGTH_LABELS = ["Sangat lemah", "Lemah", "Cukup", "Kuat", "Sangat kuat"] as const;
const STRENGTH_BAR_COLORS = [
  "bg-red-500",
  "bg-red-500",
  "bg-brand-gold",
  "bg-amber-500",
  "bg-emerald-600",
] as const;

function passwordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export default function PasswordPage() {
  const { clearAuthState } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const strength = passwordStrength(password);
  const confirmationFilled = confirmation.length > 0;
  const confirmationMatches = confirmationFilled && password === confirmation;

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
        current_password: currentPassword,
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
    <section className="mx-auto w-full max-w-xl">
      <div className="overflow-hidden rounded-3xl bg-site-surface-strong shadow-lg ring-1 ring-black/5">
        {/* Branded header band */}
        <div className="flex items-center gap-4 bg-gradient-to-br from-brand-deep via-brand-main to-brand-bright px-6 py-7 text-white sm:px-8">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="font-serif text-2xl leading-tight">Ubah Password</h1>
            <p className="text-sm text-white/80">
              Amankan akun Anda dengan password baru.
            </p>
          </div>
        </div>

        <form className="space-y-6 px-6 py-8 sm:px-8" onSubmit={handleSubmit}>
          {/* Session warning callout */}
          <div className="flex items-start gap-3 rounded-2xl border border-brand-gold/40 bg-brand-gold/10 p-4">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-gold" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-site-text">
              Setelah password diubah, <strong>semua sesi browser akan keluar</strong> dan Anda
              perlu login kembali.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="current-password" className="text-sm font-medium text-site-text">
              Password saat ini
            </Label>
            <div className="relative">
              <Input
                id="current-password"
                type={showCurrentPassword ? "text" : "password"}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
                disabled={submitting}
                placeholder="Masukkan password saat ini"
                className="h-11 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((visible) => !visible)}
                className="absolute right-0 top-0 flex h-11 w-10 items-center justify-center rounded-r-md text-site-muted transition-colors hover:text-site-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={showCurrentPassword ? "Sembunyikan password saat ini" : "Tampilkan password saat ini"}
                tabIndex={-1}
              >
                {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password" className="text-sm font-medium text-site-text">
              Password baru
            </Label>
            <div className="relative">
              <Input
                id="new-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={submitting}
                placeholder="Minimal 8 karakter"
                aria-describedby="new-password-strength"
                className="h-11 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-0 top-0 flex h-11 w-10 items-center justify-center rounded-r-md text-site-muted transition-colors hover:text-site-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div id="new-password-strength" className="flex items-center gap-3 pt-1">
              <div className="flex flex-1 gap-1.5" aria-hidden="true">
                {STRENGTH_LABELS.map((_, index) => (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      index < strength ? STRENGTH_BAR_COLORS[strength] : "bg-site-surface-muted"
                    }`}
                  />
                ))}
              </div>
              <span className="w-24 text-right text-xs font-medium text-site-muted">
                {password ? STRENGTH_LABELS[strength] : "Minimal 8 karakter"}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password-confirmation" className="text-sm font-medium text-site-text">
              Konfirmasi password baru
            </Label>
            <div className="relative">
              <Input
                id="password-confirmation"
                type={showConfirmation ? "text" : "password"}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={submitting}
                placeholder="Ulangi password baru"
                aria-invalid={confirmationFilled && !confirmationMatches}
                className="h-11 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirmation((visible) => !visible)}
                className="absolute right-0 top-0 flex h-11 w-10 items-center justify-center rounded-r-md text-site-muted transition-colors hover:text-site-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={
                  showConfirmation ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"
                }
                tabIndex={-1}
              >
                {showConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmationFilled && (
              <p
                className={`text-xs font-medium ${
                  confirmationMatches ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {confirmationMatches ? "Password cocok." : "Konfirmasi belum sama dengan password baru."}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" disabled={submitting} className="h-11 w-full font-medium">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Memproses...
              </>
            ) : (
              "Ubah Password"
            )}
          </Button>
        </form>
      </div>
    </section>
  );
}
