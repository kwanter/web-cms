"use client";

import type { SippScheduleItem } from "@/lib/cms-types";

function formatDateId(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const dayName = d.toLocaleDateString("id-ID", { weekday: "short", timeZone: "Asia/Makassar" });
  const dateFormatted = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Makassar",
  });
  return `${dayName}, ${dateFormatted}`;
}

function ScheduleCard({ item }: { item: SippScheduleItem }) {
  return (
    <article className="schedule-card">
      <div className="schedule-card__case">
        <span className="schedule-card__label">Nomor Perkara</span>
        <strong className="schedule-card__case-number">{item.case_number}</strong>
      </div>
      <div className="schedule-card__agenda">
        <span className="schedule-card__label">Agenda</span>
        <p className="schedule-card__agenda-text">{item.agenda}</p>
      </div>
      <div className="schedule-card__meta">
        <span className="schedule-card__date">{formatDateId(item.hearing_date)}</span>
        {item.courtroom && (
          <span className="schedule-card__room">{item.courtroom}</span>
        )}
      </div>
    </article>
  );
}

export function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <p>Belum ada jadwal sidang tersinkronkan.</p>
      </div>
    );
  }
  return (
    <div className="schedule-list">
      {items.map((item, i) => (
        <ScheduleCard key={`${item.case_number}-${i}`} item={item} />
      ))}
    </div>
  );
}
