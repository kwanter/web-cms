import { expect, it } from "vitest";

import { summarizeAudit } from "./report-audit.mjs";

const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 };
const report = (v, findings = {}) => JSON.stringify({ metadata: { vulnerabilities: v }, vulnerabilities: findings });

it.each(["", "<html>", "{}", '{"error":{"message":"secret"}}', report({}), report({ ...counts, high: -1 }),
  report({ ...counts, total: 1 }), report(counts, { demo: { severity: "high" } }),
])("warns without quoting invalid or unavailable audit output (%#)", (input) => {
  const result = summarizeAudit(input, 1);
  expect(result.warning).toBe(true);
  expect(result.summary).toMatch(/unavailable/i);
  expect(result.summary).not.toContain("secret");
});

it("reports a clean audit only on a successful command", () => {
  expect(summarizeAudit(report(counts), 0)).toMatchObject({ warning: false, summary: expect.stringContaining("0 high") });
  expect(summarizeAudit(report(counts), 1).warning).toBe(true);
});

it("retains findings from a nonzero npm audit without failing the advisory step", () => {
  const result = summarizeAudit(report({ ...counts, high: 1, total: 1 }, {
    "@scope/demo": { severity: "high", range: "<2", fixAvailable: true },
  }), 1);
  expect(result.warning).toBe(false);
  expect(result.summary).toContain("1 high");
  expect(result.details).toEqual(["high @scope/demo (fix available)"]);
});
