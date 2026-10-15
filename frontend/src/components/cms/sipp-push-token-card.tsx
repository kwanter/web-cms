"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { issueSippPushToken } from "@/lib/cms-admin-client";

import type { AdminSippPushTokenResponse } from "@/lib/cms-admin-types";

/**
 * The hosting cannot reach SIPP, and it has no terminal to run
 * `sipp:push-token` — so the token for the office-LAN `sipp:push` command is
 * issued from here. Shown once; the operator copies it to the LAN machine.
 */
export function SippPushTokenCard() {
  const { hasRole } = useAuth();
  const [issuing, setIssuing] = useState(false);
  const [result, setResult] = useState<AdminSippPushTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!hasRole("admin_it")) {
    return null;
  }

  const issue = async () => {
    setIssuing(true);
    setError(null);
    setResult(null);

    try {
      setResult(await issueSippPushToken());
    } catch {
      setError("Gagal menerbitkan token. Coba lagi atau periksa izin akun Anda.");
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Sinkronisasi dari Jaringan Kantor</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Dipakai bila server hosting tidak dapat menjangkau SIPP. Terbitkan token di sini,
          lalu jalankan perintah <code>sipp:push</code> dari komputer di jaringan kantor.
        </p>

        <Button type="button" variant="outline" onClick={issue} disabled={issuing}>
          {issuing ? "Menerbitkan..." : "Terbitkan Token Push"}
        </Button>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {result && (
          <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2">
            <p className="text-sm font-medium">
              Token berhasil dibuat — hanya ditampilkan sekali, salin sekarang.
            </p>
            <Input readOnly value={result.token} aria-label="Token push" />
            <p className="text-sm text-muted-foreground">Jalankan di komputer jaringan kantor:</p>
            <pre className="overflow-x-auto rounded bg-muted px-3 py-2 text-xs">{result.command}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
