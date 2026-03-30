import { readdirSync, readFileSync, statSync, existsSync } from "fs";
import { join, extname, basename, relative } from "path";

import {
  BundleAnalysisResult,
  BundleChunkInfo,
  BundleFinding,
  DEFAULT_BUNDLE_BUDGET_BYTES,
  Severity,
} from "./types";

function generateFindingId(): string {
  return `bundle-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function getFileType(filePath: string): "js" | "css" | "other" {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") return "js";
  if (ext === ".css") return "css";
  return "other";
}

function isEntryPoint(fileName: string): boolean {
  return (
    fileName.startsWith("main.") ||
    fileName.startsWith("app.") ||
    fileName.startsWith("pages/") ||
    fileName.startsWith("webpack-runtime") ||
    fileName.includes("_app") ||
    fileName.includes("_document")
  );
}

function isDynamicChunk(filePath: string): boolean {
  return (
    filePath.includes("dynamic/") ||
    filePath.includes("chunks/") ||
    filePath.includes("lazy-")
  );
}

function getBuildDirectory(projectRoot: string): string {
  const possiblePaths = [
    join(projectRoot, ".next"),
    join(projectRoot, "dist"),
    join(projectRoot, "build"),
  ];

  for (const path of possiblePaths) {
    if (existsSync(path)) {
      return path;
    }
  }

  return join(projectRoot, ".next");
}

function collectChunksFromDirectory(
  directory: string,
  basePath: string,
  chunks: BundleChunkInfo[]
): void {
  if (!existsSync(directory)) {
    return;
  }

  const entries = readdirSync(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(directory, entry.name);

    if (entry.isDirectory()) {
      collectChunksFromDirectory(fullPath, basePath, chunks);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const ext = extname(entry.name).toLowerCase();
    if (ext !== ".js" && ext !== ".mjs" && ext !== ".cjs" && ext !== ".css") {
      continue;
    }

    try {
      const stats = statSync(fullPath);
      const relativePath = relative(basePath, fullPath);
      const sizeBytes = stats.size;

      chunks.push({
        name: basename(entry.name, ext),
        path: relativePath,
        sizeBytes,
        sizeFormatted: formatBytes(sizeBytes),
        type: getFileType(entry.name),
        isEntry: isEntryPoint(entry.name),
        isDynamic: isDynamicChunk(relativePath),
      });
    } catch {
      continue;
    }
  }
}

function analyzeChunkSizes(
  chunks: BundleChunkInfo[],
  budgetBytes: number
): BundleFinding[] {
  const findings: BundleFinding[] = [];

  const entryChunks = chunks.filter((c) => c.isEntry && c.type === "js");
  for (const chunk of entryChunks) {
    if (chunk.sizeBytes > budgetBytes) {
      findings.push({
        id: generateFindingId(),
        severity: chunk.sizeBytes > budgetBytes * 2 ? Severity.High : Severity.Medium,
        category: "bundle-size",
        title: `Entry chunk exceeds budget: ${chunk.name}`,
        description: `Entry chunk "${chunk.name}" is ${chunk.sizeFormatted}, exceeding the budget of ${formatBytes(budgetBytes)}`,
        recommendation: "Consider code splitting, tree shaking, or removing unused dependencies.",
        timestamp: new Date().toISOString(),
        filePath: chunk.path,
        sizeBytes: chunk.sizeBytes,
        sizeFormatted: chunk.sizeFormatted,
        isOverBudget: true,
        budgetBytes,
      });
    }
  }

  const largeChunks = chunks.filter(
    (c) => !c.isEntry && c.sizeBytes > 300 * 1024
  );
  for (const chunk of largeChunks) {
    findings.push({
      id: generateFindingId(),
      severity: Severity.Low,
      category: "bundle-size",
      title: `Large chunk detected: ${chunk.name}`,
      description: `Chunk "${chunk.name}" is ${chunk.sizeFormatted}. Consider splitting if it contains unused code.`,
      recommendation: "Review the chunk contents and consider further code splitting.",
      timestamp: new Date().toISOString(),
      filePath: chunk.path,
      sizeBytes: chunk.sizeBytes,
      sizeFormatted: chunk.sizeFormatted,
      isOverBudget: false,
    });
  }

  return findings;
}

function generateRecommendations(
  chunks: BundleChunkInfo[],
  totalSizeBytes: number,
  budgetBytes: number
): string[] {
  const recommendations: string[] = [];

  if (totalSizeBytes > budgetBytes * 3) {
    recommendations.push(
      "Total bundle size is significantly large. Consider implementing route-based code splitting."
    );
  }

  const jsChunks = chunks.filter((c) => c.type === "js");
  const cssChunks = chunks.filter((c) => c.type === "css");

  if (jsChunks.length > 50) {
    recommendations.push(
      "High number of JS chunks detected. Review webpack chunk configuration to reduce HTTP requests."
    );
  }

  const duplicatePatterns = new Map<string, number>();
  for (const chunk of jsChunks) {
    const baseName = chunk.name.split(/[.-]/)[0];
    duplicatePatterns.set(baseName, (duplicatePatterns.get(baseName) ?? 0) + 1);
  }

  duplicatePatterns.forEach((count: number, pattern: string) => {
    if (count > 3) {
      recommendations.push(
        `Multiple chunks with "${pattern}" pattern detected. Check for potential code duplication.`
      );
    }
  });

  const largeVendorChunks = jsChunks.filter(
    (c) => c.name.includes("vendor") && c.sizeBytes > 500 * 1024
  );
  if (largeVendorChunks.length > 0) {
    recommendations.push(
      "Large vendor chunks detected. Consider using granular imports from large libraries."
    );
  }

  if (cssChunks.length > 10) {
    recommendations.push(
      "Many CSS chunks detected. Consider consolidating styles to reduce HTTP requests."
    );
  }

  if (recommendations.length === 0) {
    recommendations.push("Bundle size is within acceptable limits.");
  }

  return recommendations;
}

function detectDeadCodePatterns(chunks: BundleChunkInfo[]): BundleFinding[] {
  const findings: BundleFinding[] = [];

  const suspiciousPatterns = [
    { pattern: /\.test\./, name: "test file" },
    { pattern: /\.spec\./, name: "spec file" },
    { pattern: /__tests__/, name: "test directory" },
    { pattern: /\.stories\./, name: "storybook file" },
    { pattern: /\.mock\./, name: "mock file" },
  ];

  for (const chunk of chunks) {
    for (const { pattern, name } of suspiciousPatterns) {
      if (pattern.test(chunk.path)) {
        findings.push({
          id: generateFindingId(),
          severity: Severity.Medium,
          category: "bundle-size",
          title: `Potential dead code: ${name} in production bundle`,
          description: `Found "${chunk.path}" which appears to be a ${name} included in the production bundle.`,
          recommendation: `Exclude ${name}s from production builds using appropriate webpack plugins or configurations.`,
          timestamp: new Date().toISOString(),
          filePath: chunk.path,
          sizeBytes: chunk.sizeBytes,
          sizeFormatted: chunk.sizeFormatted,
          isOverBudget: false,
        });
      }
    }
  }

  return findings;
}

export async function runBundleAnalysis(
  projectRoot: string = process.cwd(),
  budgetBytes: number = DEFAULT_BUNDLE_BUDGET_BYTES
): Promise<BundleAnalysisResult> {
  const startTime = new Date().toISOString();
  const startPerformance = performance.now();

  const buildDir = getBuildDirectory(projectRoot);
  const buildOutputExists = existsSync(buildDir);

  const chunks: BundleChunkInfo[] = [];

  if (buildOutputExists) {
    const staticChunksDir = join(buildDir, "static", "chunks");
    const staticCssDir = join(buildDir, "static", "css");
    const serverAppDir = join(buildDir, "server", "app");

    collectChunksFromDirectory(staticChunksDir, buildDir, chunks);
    collectChunksFromDirectory(staticCssDir, buildDir, chunks);
    collectChunksFromDirectory(serverAppDir, buildDir, chunks);
  }

  const totalSizeBytes = chunks.reduce((sum, chunk) => sum + chunk.sizeBytes, 0);

  const sizeFindings = analyzeChunkSizes(chunks, budgetBytes);
  const deadCodeFindings = detectDeadCodePatterns(chunks);
  const allFindings = [...sizeFindings, ...deadCodeFindings];

  const recommendations = generateRecommendations(chunks, totalSizeBytes, budgetBytes);

  const endPerformance = performance.now();
  const endTime = new Date().toISOString();

  return {
    scanType: "bundle-analysis",
    startTime,
    endTime,
    durationMs: Math.round(endPerformance - startPerformance),
    totalSizeBytes,
    totalSizeFormatted: formatBytes(totalSizeBytes),
    chunkCount: chunks.length,
    chunks: chunks.sort((a, b) => b.sizeBytes - a.sizeBytes),
    recommendations,
    findings: allFindings,
    buildOutputExists,
  };
}

export { formatBytes, getBuildDirectory };
