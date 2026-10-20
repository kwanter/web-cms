"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

/**
 * Same-origin health handler. The browser never calls the API origin
 * directly: this Next handler (served on the public host) probes the public
 * API server-side. In particular the public browser must never reach the
 * nested CMS admin API origin.
 */
const HEALTH_PATH = "/api/health";

function MaintenanceContent() {
  const searchParams = useSearchParams();
  const message =
    searchParams.get("message") ??
    "Kami sedang melakukan pemeliharaan. Silakan coba beberapa saat lagi.";

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center px-6 py-12 sm:px-10 md:px-16 lg:px-24"
      style={{ backgroundColor: "#1a0a06" }}
    >
      <div className="w-full max-w-3xl">
        {/* Logo */}
        <div className="mb-8 flex justify-center">
          <Image
            src="/assets/pn-tanah-grogot-logo.png"
            alt="Logo Pengadilan Negeri Tanah Grogot"
            width={120}
            height={154}
            priority
            className="h-24 w-[74px] sm:h-32 sm:w-[99px] md:h-40 md:w-[124px]"
          />
        </div>

        {/* Heading — full width */}
        <h1 className="mb-4 w-full text-center text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl lg:text-6xl">
          Situs Dalam Pemeliharaan
        </h1>

        {/* Message — full width */}
        <p className="mb-8 w-full text-center text-base leading-relaxed text-gray-300 sm:text-lg md:text-xl">
          {message}
        </p>

        {/* Retry */}
        <div className="mb-10 flex justify-center">
          <RetryButton />
        </div>

        {/* Contact */}
        <div className="w-full space-y-2 text-center text-sm text-gray-400 sm:text-base">
          <p>
            Telepon:{" "}
            <a
              href="tel:054321012"
              className="transition-colors hover:text-[#fca311]"
            >
              (0543) 21012
            </a>
          </p>
          <p>
            Email:{" "}
            <a
              href="mailto:pn.tanahgrogot@gmail.com"
              className="transition-colors hover:text-[#fca311]"
            >
              pn.tanahgrogot@gmail.com
            </a>
          </p>
        </div>
      </div>

      <footer className="mt-16 text-xs text-gray-600">
        Pengadilan Negeri Tanah Grogot
      </footer>
    </div>
  );
}

export default function MaintenancePage() {
  return (
    <Suspense>
      <MaintenanceContent />
    </Suspense>
  );
}

type RetryState = "idle" | "unreachable" | "error" | "maintenance";

function RetryButton() {
  const [loading, setLoading] = useState(false);
  const [retryState, setRetryState] = useState<RetryState>("idle");

  async function handleRetry() {
    setLoading(true);
    setRetryState("idle");
    try {
      const response = await fetch(HEALTH_PATH, {
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        // The same-origin handler itself failed — it never reached the API.
        setRetryState("unreachable");
        return;
      }

      const data: { status?: string } = await response.json();

      if (data.status === "ok") {
        // Full reload is intentional: leaving maintenance mode must
        // re-bootstrap the whole app, not SPA-navigate a degraded tree.
        window.location.assign(new URL("/", window.location.href).href);
        return;
      }

      if (data.status === "maintenance") {
        setRetryState("maintenance");
        return;
      }

      if (data.status === "error") {
        setRetryState("error");
        return;
      }

      // "unavailable" (or an unrecognised payload) — the API could not be
      // reached or answered unusably. Uncertainty is never "all clear".
      setRetryState("unreachable");
    } catch {
      // Network failure or timeout — the health endpoint never answered.
      setRetryState("unreachable");
    } finally {
      setLoading(false);
    }
  }

  const retryHint =
    retryState === "unreachable"
      ? "Tidak dapat menghubungi server."
      : retryState === "error"
        ? "Server merespons dengan galat."
        : retryState === "maintenance"
          ? "Sistem masih dalam pemeliharaan."
          : "";

  return (
    <div className="flex flex-col items-center">
      <button
        onClick={handleRetry}
        disabled={loading}
        className="rounded-lg px-8 py-3 text-base font-semibold text-white transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#fca311] focus:ring-offset-2 focus:ring-offset-[#1a0a06] disabled:cursor-not-allowed disabled:opacity-60"
        style={{ backgroundColor: "#7a1e09" }}
        onMouseEnter={(e) => {
          if (!loading) e.currentTarget.style.backgroundColor = "#991f0a";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = "#7a1e09";
        }}
      >
        {loading ? "Memeriksa..." : "Coba Lagi"}
      </button>
      <p className="mt-3 h-5 text-sm text-gray-400" aria-live="polite">
        {retryHint}
      </p>
    </div>
  );
}
