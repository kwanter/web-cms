export default function JadwalSidangLoading() {
  return (
    <div style={{ maxWidth: 1392, margin: "0 auto", padding: "18px 16px 48px" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ width: 200, height: 24, background: "#efe8df", borderRadius: 4, marginBottom: 8 }} />
        <div style={{ width: 280, height: 32, background: "#efe8df", borderRadius: 4 }} />
      </div>
      <div style={{ background: "#f6f1eb", borderRadius: 8, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr 1fr", gap: 1, background: "#efe8df", padding: 1 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ background: "#f6f1eb", padding: 12 }}>
              <div style={{ width: "60%", height: 14, background: "#efe8df", borderRadius: 3 }} />
            </div>
          ))}
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr 1fr", gap: 1, background: "#efe8df", padding: 1 }}>
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} style={{ background: "#fffaf5", padding: 12 }}>
                <div style={{ width: `${60 + (j * 10) % 30}%`, height: 14, background: "#efe8df", borderRadius: 3 }} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
