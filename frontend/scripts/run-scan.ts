#!/usr/bin/env node

import { execSync } from "child_process";
import { writeFileSync, existsSync, readdirSync, readFileSync, mkdirSync } from "fs";
import { join, extname, relative } from "path";

interface ScanOptions {
  includeApiHealth: boolean;
  includeBundle: boolean;
  includeSecurity: boolean;
  outputFormat: "json" | "pretty";
  outputFile?: string;
  apiBaseUrl?: string;
  bundleBudgetBytes?: number;
}

interface ScanSummary {
  totalFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
}

interface ScanReport {
  version: string;
  generatedAt: string;
  environment: string;
  frontendUrl?: string;
  apiBaseUrl?: string;
  apiHealth?: unknown;
  bundleAnalysis?: unknown;
  security?: unknown;
  summary: ScanSummary;
}

const REPORT_VERSION = "1.0.0";

function getProjectRoot(): string {
  return join(__dirname, "..");
}

function collectSourceFiles(rootDir: string): Array<{ path: string; content: string }> {
  const files: Array<{ path: string; content: string }> = [];
  const srcDir = join(rootDir, "src");

  if (!existsSync(srcDir)) {
    return files;
  }

  function walkDirectory(dir: string): void {
    const entries = readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) {
          continue;
        }
        walkDirectory(fullPath);
        continue;
      }

      const ext = extname(entry.name);
      if (ext !== ".ts" && ext !== ".tsx" && ext !== ".js" && ext !== ".jsx") {
        continue;
      }

      if (entry.name.includes(".test.") || entry.name.includes(".spec.")) {
        continue;
      }

      try {
        const content = readFileSync(fullPath, "utf-8");
        files.push({
          path: relative(rootDir, fullPath),
          content,
        });
      } catch {
        continue;
      }
    }
  }

  walkDirectory(srcDir);
  return files;
}

async function normalizeScanOrigin(override?: string): Promise<string> {
  // Scan endpoints are absolute paths like `/api/v1/public/...` and
  // `/api/v1/health`, so the base must be a backend ORIGIN (no API suffix).
  // Accept either a bare origin or a full API base and strip known suffixes.
  const {
    getBackendOrigin,
    SERVER_API_SUFFIX,
    BROWSER_API_SUFFIX,
  } = await import("../src/lib/api-config");

  if (!override) {
    return getBackendOrigin();
  }

  let value = override.trim().replace(/\/+$/, "");
  if (value.endsWith(SERVER_API_SUFFIX)) {
    value = value.slice(0, -SERVER_API_SUFFIX.length);
  } else if (value.endsWith(BROWSER_API_SUFFIX)) {
    value = value.slice(0, -BROWSER_API_SUFFIX.length);
  }
  value = value.replace(/\/+$/, "");

  try {
    return new URL(value).origin;
  } catch {
    // Fall back to the canonical origin rather than probing a malformed base.
    return getBackendOrigin();
  }
}

async function runApiHealthScan(baseUrl?: string): Promise<unknown> {
  const { runApiHealthScan: runScan } = await import(
    "../src/lib/scan/api-health-checker"
  );
  const { DEFAULT_API_ENDPOINTS } = await import("../src/lib/scan/types");

  // Inventory: health + required homepage/navigation + posts listing.
  // Homepage 404 is a failure (expectedStatus is [200] only).
  const origin = await normalizeScanOrigin(baseUrl);
  return runScan(DEFAULT_API_ENDPOINTS, { baseUrl: origin });
}

async function runBundleAnalysis(budgetBytes?: number): Promise<unknown> {
  const { runBundleAnalysis: runAnalysis } = await import("../src/lib/scan/bundle-analyzer");

  const projectRoot = getProjectRoot();
  return runAnalysis(projectRoot, budgetBytes);
}

async function runSecurityScan(): Promise<unknown> {
  const { scanMultipleFiles } = await import("../src/lib/scan/security-scanner");

  const projectRoot = getProjectRoot();
  const files = collectSourceFiles(projectRoot);

  return scanMultipleFiles(files);
}

function countFindingsBySeverity(findings: Array<{ severity: string }>): ScanSummary {
  const summary: ScanSummary = {
    totalFindings: findings.length,
    criticalCount: 0,
    highCount: 0,
    mediumCount: 0,
    lowCount: 0,
    infoCount: 0,
  };

  for (const finding of findings) {
    switch (finding.severity) {
      case "critical":
        summary.criticalCount++;
        break;
      case "high":
        summary.highCount++;
        break;
      case "medium":
        summary.mediumCount++;
        break;
      case "low":
        summary.lowCount++;
        break;
      case "info":
        summary.infoCount++;
        break;
    }
  }

  return summary;
}

function extractFindings(results: {
  apiHealth?: { findings?: Array<{ severity: string }> };
  bundleAnalysis?: { findings?: Array<{ severity: string }> };
  security?: { findings?: Array<{ severity: string }> };
}): Array<{ severity: string }> {
  const allFindings: Array<{ severity: string }> = [];

  if (results.apiHealth?.findings) {
    allFindings.push(...results.apiHealth.findings);
  }

  if (results.bundleAnalysis?.findings) {
    allFindings.push(...results.bundleAnalysis.findings);
  }

  if (results.security?.findings) {
    allFindings.push(...results.security.findings);
  }

  return allFindings;
}

function formatPrettyReport(report: ScanReport): string {
  const lines: string[] = [];

  lines.push("═".repeat(60));
  lines.push("  FRONTEND SCAN REPORT");
  lines.push("═".repeat(60));
  lines.push("");

  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Environment: ${report.environment}`);
  lines.push(`Version: ${report.version}`);
  lines.push("");

  lines.push("─".repeat(60));
  lines.push("  SUMMARY");
  lines.push("─".repeat(60));
  lines.push(`Total Findings: ${report.summary.totalFindings}`);
  lines.push(`  Critical: ${report.summary.criticalCount}`);
  lines.push(`  High: ${report.summary.highCount}`);
  lines.push(`  Medium: ${report.summary.mediumCount}`);
  lines.push(`  Low: ${report.summary.lowCount}`);
  lines.push(`  Info: ${report.summary.infoCount}`);
  lines.push("");

  const apiHealth = report.apiHealth as {
    totalEndpoints?: number;
    healthyEndpoints?: number;
    unhealthyEndpoints?: number;
    findings?: Array<{ title: string; severity: string }>;
  } | undefined;

  if (apiHealth) {
    lines.push("─".repeat(60));
    lines.push("  API HEALTH");
    lines.push("─".repeat(60));
    lines.push(`Total Endpoints: ${apiHealth.totalEndpoints ?? 0}`);
    lines.push(`Healthy: ${apiHealth.healthyEndpoints ?? 0}`);
    lines.push(`Unhealthy: ${apiHealth.unhealthyEndpoints ?? 0}`);
    if (apiHealth.findings && apiHealth.findings.length > 0) {
      lines.push("");
      lines.push("Findings:");
      for (const f of apiHealth.findings) {
        lines.push(`  [${f.severity.toUpperCase()}] ${f.title}`);
      }
    }
    lines.push("");
  }

  const bundleAnalysis = report.bundleAnalysis as {
    totalSizeFormatted?: string;
    chunkCount?: number;
    buildOutputExists?: boolean;
    recommendations?: string[];
    findings?: Array<{ title: string; severity: string }>;
  } | undefined;

  if (bundleAnalysis) {
    lines.push("─".repeat(60));
    lines.push("  BUNDLE ANALYSIS");
    lines.push("─".repeat(60));
    lines.push(`Build Output Exists: ${bundleAnalysis.buildOutputExists ?? false}`);
    lines.push(`Total Size: ${bundleAnalysis.totalSizeFormatted ?? "N/A"}`);
    lines.push(`Chunk Count: ${bundleAnalysis.chunkCount ?? 0}`);
    if (bundleAnalysis.recommendations && bundleAnalysis.recommendations.length > 0) {
      lines.push("");
      lines.push("Recommendations:");
      for (const rec of bundleAnalysis.recommendations) {
        lines.push(`  • ${rec}`);
      }
    }
    if (bundleAnalysis.findings && bundleAnalysis.findings.length > 0) {
      lines.push("");
      lines.push("Findings:");
      for (const f of bundleAnalysis.findings) {
        lines.push(`  [${f.severity.toUpperCase()}] ${f.title}`);
      }
    }
    lines.push("");
  }

  const security = report.security as {
    totalChecks?: number;
    passedChecks?: number;
    failedChecks?: number;
    findings?: Array<{ title: string; severity: string; location?: string }>;
  } | undefined;

  if (security) {
    lines.push("─".repeat(60));
    lines.push("  SECURITY");
    lines.push("─".repeat(60));
    lines.push(`Total Checks: ${security.totalChecks ?? 0}`);
    lines.push(`Passed: ${security.passedChecks ?? 0}`);
    lines.push(`Failed: ${security.failedChecks ?? 0}`);
    if (security.findings && security.findings.length > 0) {
      lines.push("");
      lines.push("Findings:");
      for (const f of security.findings.slice(0, 20)) {
        const location = f.location ? ` (${f.location})` : "";
        lines.push(`  [${f.severity.toUpperCase()}] ${f.title}${location}`);
      }
      if (security.findings.length > 20) {
        lines.push(`  ... and ${security.findings.length - 20} more`);
      }
    }
    lines.push("");
  }

  lines.push("═".repeat(60));

  return lines.join("\n");
}

function parseArgs(): ScanOptions {
  const args = process.argv.slice(2);
  const options: ScanOptions = {
    includeApiHealth: true,
    includeBundle: true,
    includeSecurity: true,
    outputFormat: "json",
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === "--no-api") {
      options.includeApiHealth = false;
    } else if (arg === "--no-bundle") {
      options.includeBundle = false;
    } else if (arg === "--no-security") {
      options.includeSecurity = false;
    } else if (arg === "--api-only") {
      options.includeBundle = false;
      options.includeSecurity = false;
    } else if (arg === "--bundle-only") {
      options.includeApiHealth = false;
      options.includeSecurity = false;
    } else if (arg === "--security-only") {
      options.includeApiHealth = false;
      options.includeBundle = false;
    } else if (arg === "--pretty") {
      options.outputFormat = "pretty";
    } else if (arg === "--output" || arg === "-o") {
      options.outputFile = args[++i];
    } else if (arg === "--api-base-url") {
      options.apiBaseUrl = args[++i];
    } else if (arg === "--budget") {
      const budgetArg = args[++i];
      if (budgetArg) {
        const match = budgetArg.match(/^(\d+)(kb|mb)?$/i);
        if (match) {
          const value = parseInt(match[1], 10);
          const unit = (match[2] ?? "").toLowerCase();
          if (unit === "mb") {
            options.bundleBudgetBytes = value * 1024 * 1024;
          } else if (unit === "kb") {
            options.bundleBudgetBytes = value * 1024;
          } else {
            options.bundleBudgetBytes = value;
          }
        }
      }
    } else if (arg === "--help" || arg === "-h") {
      console.log(`
Frontend Scan Tool

Usage: npx tsx scripts/run-scan.ts [options]

Options:
  --no-api           Skip API health checks
  --no-bundle        Skip bundle analysis
  --no-security      Skip security scan
  --api-only         Run only API health checks
  --bundle-only      Run only bundle analysis
  --security-only    Run only security scan
  --pretty           Output in human-readable format
  --output, -o FILE  Write output to file
  --api-base-url URL Base URL for API health checks
  --budget SIZE      Bundle size budget (e.g., 500kb, 1mb)
  --help, -h         Show this help message

Examples:
  npx tsx scripts/run-scan.ts --pretty
  npx tsx scripts/run-scan.ts --security-only --output security-report.json
  npx tsx scripts/run-scan.ts --bundle-only --budget 300kb
`);
      process.exit(0);
    }
  }

  return options;
}

async function main(): Promise<void> {
  const options = parseArgs();

  console.error("Starting frontend scan...");
  console.error(`API Health: ${options.includeApiHealth ? "enabled" : "disabled"}`);
  console.error(`Bundle Analysis: ${options.includeBundle ? "enabled" : "disabled"}`);
  console.error(`Security Scan: ${options.includeSecurity ? "enabled" : "disabled"}`);
  console.error("");

  const results: {
    apiHealth?: unknown;
    bundleAnalysis?: unknown;
    security?: unknown;
  } = {};

  try {
    if (options.includeApiHealth) {
      console.error("Running API health scan...");
      try {
        results.apiHealth = await runApiHealthScan(options.apiBaseUrl);
      } catch (error) {
        console.error(`API health scan failed: ${error instanceof Error ? error.message : String(error)}`);
        results.apiHealth = {
          scanType: "api-health",
          error: error instanceof Error ? error.message : String(error),
          findings: [],
        };
      }
    }

    if (options.includeBundle) {
      console.error("Running bundle analysis...");
      try {
        results.bundleAnalysis = await runBundleAnalysis(options.bundleBudgetBytes);
      } catch (error) {
        console.error(`Bundle analysis failed: ${error instanceof Error ? error.message : String(error)}`);
        results.bundleAnalysis = {
          scanType: "bundle-analysis",
          error: error instanceof Error ? error.message : String(error),
          findings: [],
        };
      }
    }

    if (options.includeSecurity) {
      console.error("Running security scan...");
      try {
        results.security = await runSecurityScan();
      } catch (error) {
        console.error(`Security scan failed: ${error instanceof Error ? error.message : String(error)}`);
        results.security = {
          scanType: "security",
          error: error instanceof Error ? error.message : String(error),
          findings: [],
        };
      }
    }

    const allFindings = extractFindings(results as Parameters<typeof extractFindings>[0]);
    const summary = countFindingsBySeverity(allFindings);

    // Report metadata only. Frontend origin is for identity reporting —
    // never used as a backend API discovery base. Backend origin comes
    // from the canonical resolver (or an explicit CLI override).
    const { getFrontendOrigin } = await import("../src/lib/api-config");

    const report: ScanReport = {
      version: REPORT_VERSION,
      generatedAt: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? "development",
      frontendUrl: getFrontendOrigin() ?? undefined,
      apiBaseUrl: await normalizeScanOrigin(options.apiBaseUrl),
      apiHealth: results.apiHealth,
      bundleAnalysis: results.bundleAnalysis,
      security: results.security,
      summary,
    };

    let output: string;
    if (options.outputFormat === "pretty") {
      output = formatPrettyReport(report);
    } else {
      output = JSON.stringify(report, null, 2);
    }

    if (options.outputFile) {
      const outputDir = join(getProjectRoot(), options.outputFile);
      writeFileSync(outputDir, output, "utf-8");
      console.error(`Report written to: ${options.outputFile}`);
    } else {
      console.log(output);
    }

    const exitCode = summary.criticalCount > 0 ? 2 : summary.highCount > 0 ? 1 : 0;
    process.exit(exitCode);
  } catch (error) {
    console.error(`Scan failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

main();
