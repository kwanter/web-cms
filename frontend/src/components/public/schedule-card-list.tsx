"use client";

import { CalendarDays, ExternalLink } from "lucide-react";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { SippScheduleItem } from "@/lib/cms-types";

/**
 * Env-configurable SIPP deep link. Absent → the secondary link is omitted
 * rather than shipped broken. "{nomor}" is the required placeholder; a
 * pattern without it is treated as unusable.
 */
const SIPP_URL_PATTERN = process.env.NEXT_PUBLIC_SIPP_DETAIL_URL_PATTERN;

function buildSippUrl(caseNumber: string): string | null {
  if (!SIPP_URL_PATTERN || !SIPP_URL_PATTERN.includes("{nomor}")) return null;
  return SIPP_URL_PATTERN.replace("{nomor}", encodeURIComponent(caseNumber));
}

function formatDateId(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const dayName = d.toLocaleDateString("id-ID", { weekday: "long", timeZone: "Asia/Makassar" });
  const dateFormatted = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Makassar",
  });
  return `${dayName}, ${dateFormatted}`;
}

function formatTime(timeStr: string | null): string | null {
  if (!timeStr) return null;
  const parts = timeStr.split(":");
  return parts.length >= 2 ? `${parts[0]}:${parts[1]} WITA` : null;
}

function formatPartiesSummary(summary: string): string {
  const labelMatch = /^\s*([^:\n]+):[ \t]*/.exec(summary);
  const label = labelMatch?.[1].trim() || "Pihak";
  const details = summary.slice(labelMatch?.[0].length ?? 0).trimStart();

  return details ? `${label}:\n${details}` : `${label}:`;
}

function ScheduleCard({ item }: { item: SippScheduleItem }) {
  const [open, setOpen] = useState(false);
  const time = formatTime(item.hearing_time);
  const sippUrl = buildSippUrl(item.case_number);

  const openPanel = () => setOpen(true);

  return (
    <>
      <button type="button" className="schedule-card" onClick={openPanel} aria-haspopup="dialog">
        <span className="schedule-card__case">
          <span className="schedule-card__label">Nomor Perkara</span>
          <strong className="schedule-card__case-number">{item.case_number}</strong>
          {item.parties_summary ? (
            <span className="schedule-card__parties">{formatPartiesSummary(item.parties_summary)}</span>
          ) : null}
        </span>
        <span className="schedule-card__agenda">
          <span className="schedule-card__label">Agenda</span>
          <span className="schedule-card__agenda-text">{item.agenda}</span>
        </span>
        <span className="schedule-card__meta">
          <span className="schedule-card__date">
            <CalendarDays size={13} aria-hidden="true" /> {formatDateId(item.hearing_date)}
          </span>
          {time && <span className="schedule-card__time">{time}</span>}
          {item.courtroom && <span className="schedule-card__room">{item.courtroom}</span>}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="schedule-dialog__title text-left text-xl leading-snug">
              {item.case_number}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Rincian jadwal sidang perkara {item.case_number}
            </DialogDescription>
          </DialogHeader>

          {item.parties_summary ? (
            <p className="perkara-detail__parties">
              {formatPartiesSummary(item.parties_summary)}
            </p>
          ) : (
            <p className="perkara-detail__parties perkara-detail__parties--empty">
              Daftar para pihak belum tersedia untuk perkara ini.
            </p>
          )}

          <dl className="meta-list meta-list--dialog">
            <div>
              <dt>Agenda</dt>
              <dd>{item.agenda}</dd>
            </div>
            <div>
              <dt>Hari / Tanggal</dt>
              <dd>{formatDateId(item.hearing_date)}</dd>
            </div>
            <div>
              <dt>Jam Sidang</dt>
              <dd>{time ?? "—"}</dd>
            </div>
            <div>
              <dt>Ruang Sidang</dt>
              <dd>{item.courtroom ?? "—"}</dd>
            </div>
          </dl>

          {sippUrl ? (
            <a
              href={sippUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button button--ghost perkara-detail__sipp"
            >
              Buka di SIPP <ExternalLink size={14} aria-hidden="true" />
              <span className="sr-only">(terbuka di tab baru)</span>
            </a>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <p>Belum ada jadwal sidang tersinkron.</p>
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
