interface StatusTileProps {
  title: string;
  status: "healthy" | "unhealthy" | "unknown" | "warn";
  children: React.ReactNode;
  icon: React.ReactNode;
}

export default function StatusTile({ title, status, children, icon }: StatusTileProps) {
  const badgeColor = {
    healthy: "bg-accent-green-soft text-green-800",
    unhealthy: "bg-red-100 text-red-800",
    warn: "bg-amber-100 text-amber-800",
    unknown: "bg-site-surface-muted text-site-muted",
  }[status];

  const badgeText = {
    healthy: "Sehat",
    unhealthy: "Tidak sehat",
    warn: "Peringatan",
    unknown: "Tidak diketahui",
  }[status];

  return (
    <div className="rounded-xl border border-site-line bg-site-surface-strong p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-site-text">
          {icon}
          {title}
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badgeColor}`}>
          {badgeText}
        </span>
      </div>
      <div className="text-sm text-site-muted">{children}</div>
    </div>
  );
}
