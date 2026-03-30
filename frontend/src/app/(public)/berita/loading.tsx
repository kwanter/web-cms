export default function BeritaLoading() {
  return (
    <div style={{ maxWidth: 1392, margin: "0 auto", padding: "18px 16px 48px" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ width: 200, height: 24, background: "#efe8df", borderRadius: 4, marginBottom: 8 }} />
        <div style={{ width: 320, height: 32, background: "#efe8df", borderRadius: 4 }} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 18 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} style={{ background: "#f6f1eb", borderRadius: 8, padding: 16 }}>
            <div style={{ width: "100%", height: 180, background: "#efe8df", borderRadius: 6, marginBottom: 12 }} />
            <div style={{ width: "70%", height: 18, background: "#efe8df", borderRadius: 3, marginBottom: 8 }} />
            <div style={{ width: "100%", height: 14, background: "#efe8df", borderRadius: 3, marginBottom: 4 }} />
            <div style={{ width: "80%", height: 14, background: "#efe8df", borderRadius: 3 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
