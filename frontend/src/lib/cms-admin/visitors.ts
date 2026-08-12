import { adminRequest } from "./core";

// ── Visitor Analytics ──────────────────────────────────

export type VisitorOverview = {
  total: number;
  today: number;
  week: number;
  month: number;
  year: number;
};

export type VisitorRangeResponse = {
  from: string;
  to: string;
  unique_visitors: number;
  total_visits: number;
};

export type VisitorBreakdownRow = {
  label: string;
  value: number;
};

export type VisitorBreakdownResponse = {
  group: string;
  year: number;
  month: number | null;
  data: VisitorBreakdownRow[];
};

export async function getVisitorOverview(): Promise<VisitorOverview> {
  return adminRequest<VisitorOverview>("admin/visitors/overview");
}

export async function getVisitorRange(
  from: string,
  to: string,
): Promise<VisitorRangeResponse> {
  return adminRequest<VisitorRangeResponse>("admin/visitors", {
    searchParams: { from, to },
  });
}

export async function getVisitorBreakdown(
  group: "daily" | "monthly",
  year: number,
  month?: number,
): Promise<VisitorBreakdownResponse> {
  return adminRequest<VisitorBreakdownResponse>("admin/visitors/breakdown", {
    searchParams: { group, year, month },
  });
}
