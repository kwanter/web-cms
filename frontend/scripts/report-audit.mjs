import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const levels = ["critical", "high", "moderate", "low", "info"];
const unavailable = {
  warning: true,
  summary: "Full npm audit unavailable. Check registry access and the audit output.",
  details: [],
};

export function summarizeAudit(input, exitCode) {
  let report;
  try {
    report = JSON.parse(input);
  } catch {
    return unavailable;
  }
  const counts = report?.metadata?.vulnerabilities;
  const findings = report?.vulnerabilities;
  if (report?.error || !counts || !findings || typeof findings !== "object" || Array.isArray(findings)) {
    return unavailable;
  }

  // npm exits 1 for findings as well as for some registry failures.
  const entries = Object.entries(findings);
  if (counts.total !== entries.length || ![0, 1].includes(exitCode) ||
      (exitCode !== 0 && counts.total === 0) ||
      entries.some(([, item]) => !levels.includes(item?.severity)) ||
      levels.some((level) => counts[level] !== entries.filter(([, item]) => item.severity === level).length)) {
    return unavailable;
  }

  return {
    warning: false,
    summary: "Full npm audit (advisory only) — " + levels.map((key) => `${counts[key]} ${key}`).join(", "),
    details: entries.filter(([, item]) => ["critical", "high"].includes(item.severity))
      .map(([name, item]) => `${item.severity} ${name.replace(/[^a-zA-Z0-9@/._-]/g, "?")} (${item.fixAvailable ? "fix available" : "no fix reported"})`),
  };
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const result = summarizeAudit(readFileSync(0, "utf8"), Number(process.argv[2]));
  console.log((result.warning ? "::warning::" : "") + result.summary);
  for (const detail of result.details) console.log(detail);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, (result.warning ? "**Warning** " : "") + result.summary + "\n\n");
  }
}
