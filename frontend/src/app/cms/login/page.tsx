"use client";

import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { AdminApiError, ValidationError } from "@/lib/cms-admin-client";
import { sanitizeRedirect } from "@/lib/sanitize-redirect";

import type { LoginRequest } from "@/lib/cms-admin-types";

function CmsLoginContent() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = sanitizeRedirect(searchParams.get("redirect"));

  const [nip, setNip] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [tokenExpired, setTokenExpired] = useState(false);

  // Redirect away if already authenticated
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(redirect);
    }
  }, [isLoading, isAuthenticated, router, redirect]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError(null);
      setFieldErrors({});
      setTokenExpired(false);
      setSubmitting(true);

      try {
        await login({ nip, password } satisfies LoginRequest);
        router.push(redirect);
      } catch (err) {
        if (err instanceof ValidationError) {
          setFieldErrors(err.fieldErrors);
          setError(err.fieldErrors.nip?.[0] ?? "Periksa kembali data yang dimasukkan.");
        } else if (err instanceof AdminApiError && err.status === 419) {
          // The form was rendered before the XSRF cookie expired or was
          // replaced, so the CSRF token no longer matches. Resubmitting cannot
          // succeed — only a reload hands the form a fresh token.
          setTokenExpired(true);
          setError(
            "Token keamanan telah kedaluwarsa atau tidak valid. Silakan muat ulang halaman ini.",
          );
        } else {
          setError("Terjadi kesalahan. Silakan coba lagi.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [nip, password, login, router, redirect],
  );

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-50 via-white to-amber-50/30 p-4">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
          <span className="text-sm">Memeriksa sesi...</span>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-50 via-white to-amber-50/30 p-4">
      <div className="w-full max-w-sm space-y-8 rounded-xl bg-white p-8 shadow-lg ring-1 ring-black/5">
        {/* Court Emblem & Branding */}
        <div className="flex flex-col items-center space-y-4 text-center">
          <div className="relative h-20 w-20 overflow-hidden rounded-full bg-white shadow-md ring-2 ring-slate-100">
            <img
              src="/assets/pn-tanah-grogot-logo.png"
              alt="Logo Pengadilan Negeri Tanah Grogot"
              className="h-full w-full object-contain p-2"
            />
          </div>
          <div className="space-y-1">
            <h1 className="font-serif text-xl font-semibold text-slate-900">
              Sistem Manajemen Konten
            </h1>
            <p className="text-sm text-slate-600">Pengadilan Negeri Tanah Grogot</p>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            <div className="space-y-2">
              <p>{error}</p>
              {tokenExpired && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => window.location.reload()}
                >
                  Muat ulang halaman
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="nip" className="text-sm font-medium text-slate-700">
              NIP
            </Label>
            <Input
              id="nip"
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              disabled={submitting}
              placeholder="Masukkan NIP Anda"
              aria-invalid={!!fieldErrors.nip}
              aria-describedby={fieldErrors.nip ? "nip-error" : undefined}
              className="h-11"
            />
            {fieldErrors.nip && (
              <p id="nip-error" className="flex items-center gap-1 text-xs text-red-600">
                <AlertCircle className="h-3 w-3" />
                {fieldErrors.nip[0]}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-medium text-slate-700">
              Password
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                disabled={submitting}
                placeholder="Masukkan password"
                aria-invalid={!!fieldErrors.password}
                aria-describedby={
                  fieldErrors.password ? "password-error" : "password-hint"
                }
                className="h-11 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 top-0 flex h-11 w-10 items-center justify-center text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-r-md"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {fieldErrors.password && (
              <p
                id="password-error"
                className="flex items-center gap-1 text-xs text-red-600"
              >
                <AlertCircle className="h-3 w-3" />
                {fieldErrors.password[0]}
              </p>
            )}
            <p id="password-hint" className="text-xs text-slate-500">
              Gunakan password yang diberikan oleh admin IT
            </p>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="h-11 w-full font-medium"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memproses...
              </>
            ) : (
              "Masuk"
            )}
          </Button>
        </form>

        {/* Back Link */}
        <div className="flex justify-center pt-2">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CmsLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <CmsLoginContent />
    </Suspense>
  );
}