interface StatusTileProps {
  title: string;
  status: "healthy" | "unhealthy" | "unknown" | "warn";
  children: React.ReactNode;
  icon: React.ReactNode;
}

export default function StatusTile({ title, status, children, icon }: StatusTileProps) {
  const borderColor = {
    healthy: "border-green-500",
    unhealthy: "border-red-500",
    warn: "border-amber-500",
    unknown: "border-gray-400",
  }[status];

  const badgeColor = {
    healthy: "bg-green-100 text-green-800",
    unhealthy: "bg-red-100 text-red-800",
    warn: "bg-amber-100 text-amber-800",
    unknown: "bg-gray-100 text-gray-600",
  }[status];

  const badgeText = {
    healthy: "Sehat",
    unhealthy: "Tidak sehat",
    warn: "Peringatan",
    unknown: "Tidak diketahui",
  }[status];

  return (
    <div className={`rounded-lg border-l-4 ${borderColor} bg-white p-4 shadow-sm`}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
          {icon}
          {title}
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badgeColor}`}>
          {badgeText}
        </span>
      </div>
      <div className="text-sm text-gray-600">{children}</div>
    </div>
  );
}
