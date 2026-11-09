import { describe, expect, it } from "vitest";

import {
  primarySaveLabel,
  primarySaveStatus,
  publicationProblem,
} from "@/components/cms/wp-editor/wp-publication";

describe("publicationProblem", () => {
  it("accepts a draft with no date", () => {
    expect(publicationProblem({ status: "draft", publishedAt: null })).toBeNull();
  });

  it("accepts a scheduled record that has a date", () => {
    expect(
      publicationProblem({ status: "scheduled", publishedAt: "2026-11-10T09:00" }),
    ).toBeNull();
  });

  it("rejects a scheduled record without a date", () => {
    expect(publicationProblem({ status: "scheduled", publishedAt: null })).toBe(
      "Status Scheduled memerlukan tanggal jadwal publish.",
    );
  });

  it("accepts a published record with or without an explicit date", () => {
    expect(publicationProblem({ status: "published", publishedAt: null })).toBeNull();
    expect(
      publicationProblem({ status: "published", publishedAt: "2026-11-10T09:00" }),
    ).toBeNull();
  });
});

describe("primarySaveStatus", () => {
  it("publishes a draft", () => {
    expect(primarySaveStatus("draft")).toBe("published");
  });

  it("keeps a scheduled record scheduled", () => {
    expect(primarySaveStatus("scheduled")).toBe("scheduled");
  });

  it("keeps a published record published", () => {
    expect(primarySaveStatus("published")).toBe("published");
  });
});

describe("primarySaveLabel", () => {
  it("labels each status", () => {
    expect(primarySaveLabel("draft")).toBe("Publish");
    expect(primarySaveLabel("scheduled")).toBe("Jadwalkan");
    expect(primarySaveLabel("published")).toBe("Update");
  });
});
