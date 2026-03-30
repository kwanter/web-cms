"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body style={{ margin: 0, background: "#ece7e0", fontFamily: "'Source Sans 3', sans-serif" }}>
        <div style={{ maxWidth: 640, margin: "120px auto", padding: "0 16px", textAlign: "center" }}>
          <h1 style={{ color: "#5a120e", fontSize: 28, marginBottom: 12 }}>
            Kesalahan Sistem
          </h1>
          <p style={{ color: "#765947", fontSize: 16, marginBottom: 24 }}>
            Terjadi kesalahan tidak terduga. Silakan muat ulang halaman.
          </p>
      <button
        type="button"
        onClick={reset}
            style={{
              background: "#7a110c",
              color: "#fff",
              border: "none",
              padding: "10px 24px",
              borderRadius: 6,
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            Muat Ulang
          </button>
        </div>
      </body>
    </html>
  );
}
