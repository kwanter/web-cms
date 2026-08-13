import { describe, expect, it } from "vitest";

import { AdminApiError, ValidationError } from "@/lib/cms-admin/core";

describe("AdminApiError", () => {
  it("uses response message when present", () => {
    const error = new AdminApiError(500, { message: "Server exploded" });
    expect(error.status).toBe(500);
    expect(error.message).toBe("Server exploded");
    expect(error.name).toBe("AdminApiError");
  });

  it("falls back to status text when data is null", () => {
    const error = new AdminApiError(503, null);
    expect(error.message).toBe("API error 503");
  });
});

describe("ValidationError", () => {
  it("carries field errors", () => {
    const error = new ValidationError({ label: ["Label wajib diisi"] });
    expect(error.status).toBe(422);
    expect(error.fieldErrors).toEqual({ label: ["Label wajib diisi"] });
    expect(error.name).toBe("ValidationError");
  });
});
