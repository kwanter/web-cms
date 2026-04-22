export default function PublicLoading() {
  return (
    <div style={{ maxWidth: 640, margin: "80px auto", padding: "0 16px", textAlign: "center" }}>
      <div
        style={{
          width: 40,
          height: 40,
          margin: "0 auto 16px",
          border: "3px solid #efe8df",
          borderTopColor: "#7a110c",
          borderRadius: "50%",
          animation: "spin 0.8s linear infinite",
        }}
      />
      <p style={{ color: "#765947", fontSize: 15 }}>Memuat halaman...</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
