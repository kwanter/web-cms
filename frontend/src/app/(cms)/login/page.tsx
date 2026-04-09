"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/hooks/use-auth";
import { ValidationError } from "@/lib/cms-admin-client";

import styles from "./login.module.css";

import type { LoginRequest } from "@/lib/cms-admin-types";


export default function CmsLoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const router = useRouter();

  const [nip, setNip] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  // Redirect away if already authenticated
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/cms/dashboard");
    }
  }, [isLoading, isAuthenticated, router]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError(null);
      setFieldErrors({});
      setSubmitting(true);

      try {
        await login({ nip, password } satisfies LoginRequest);
        router.push("/cms/dashboard");
      } catch (err) {
        if (err instanceof ValidationError) {
          setFieldErrors(err.fieldErrors);
          setError(err.fieldErrors.nip?.[0] ?? "Periksa kembali data yang dimasukkan.");
        } else {
          setError("Terjadi kesalahan. Silakan coba lagi.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [nip, password, login, router],
  );

  if (isLoading) {
    return (
      <div className={styles.cmsLogin}>
        <div className={styles.cmsLogin__card}>
          <p>Memeriksa sesi...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className={styles.cmsLogin}>
      <div className={styles.cmsLogin__card}>
        <div className={styles.cmsLogin__header}>
          <h1 className={styles.cmsLogin__title}>CMS Admin</h1>
          <p className={styles.cmsLogin__subtitle}>Pengadilan Negeri Tanah Grogot</p>
        </div>

        {error && (
          <div className={styles.cmsLogin__error} role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.cmsLogin__form}>
          <div className={styles.cmsLogin__field}>
            <label htmlFor="nip" className={styles.cmsLogin__label}>
              NIP
            </label>
            <input
              id="nip"
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              disabled={submitting}
              className={styles.cmsLogin__input}
              aria-invalid={!!fieldErrors.nip}
            />
            {fieldErrors.nip && (
              <p className={styles.cmsLogin__fieldError}>{fieldErrors.nip[0]}</p>
            )}
          </div>

          <div className={styles.cmsLogin__field}>
            <label htmlFor="password" className={styles.cmsLogin__label}>
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              disabled={submitting}
              className={styles.cmsLogin__input}
              aria-invalid={!!fieldErrors.password}
            />
            {fieldErrors.password && (
              <p className={styles.cmsLogin__fieldError}>{fieldErrors.password[0]}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={styles.cmsLogin__submit}
          >
            {submitting ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
