"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ChartDatum } from "@/lib/cms-types";

export function CaseStatisticsChart({
  data,
  color = "#8d1f16",
}: {
  data: ChartDatum[];
  color?: string;
}) {
  if (data.length === 0) {
    return <p className="plain-text">Belum ada data statistik yang bisa divisualisasikan.</p>;
  }

  return (
    <div className="chart-shell">
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(115, 74, 45, 0.16)" />
          <XAxis
            dataKey="label"
            tick={{ fill: "#6f5648", fontSize: 12 }}
            interval={0}
            axisLine={false}
            tickLine={false}
          />
          <YAxis tick={{ fill: "#6f5648", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "rgba(141, 31, 22, 0.08)" }}
            contentStyle={{
              borderRadius: 18,
              border: "1px solid rgba(115, 74, 45, 0.14)",
              boxShadow: "0 16px 34px rgba(78, 30, 16, 0.08)",
            }}
          />
          <Bar dataKey="value" fill={color} radius={[16, 16, 8, 8]} maxBarSize={72} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
