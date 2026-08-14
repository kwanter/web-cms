"use client";

export default function CmsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      style={{
        maxWidth: 640,
        margin: "80px auto",
        padding: "0 16px",
        textAlign: "center",
      }}
    >
      <h1 style={{ color: "#5a120e", fontSize: 24, marginBottom: 12 }}>
        Terjadi Kesalahan
      </h1>
      <p style={{ color: "#765947", fontSize: 16, marginBottom: 24 }}>
        Maaf, halaman tidak dapat dimuat. Silakan coba lagi.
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
        Coba Lagi
      </button>
    </div>
  );
}
