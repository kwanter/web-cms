export enum Severity {
  Critical = "critical",
  High = "high",
  Medium = "medium",
  Low = "low",
  Info = "info",
}

export type FindingCategory =
  | "api-health"
  | "bundle-size"
  | "security"
  | "performance"
  | "accessibility"
  | "best-practices";

export interface BaseFinding {
  id: string;
  severity: Severity;
  category: FindingCategory;
  title: string;
  description: string;
  recommendation: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface ApiHealthFinding extends BaseFinding {
  category: "api-health";
  endpoint: string;
  statusCode?: number;
  responseTimeMs?: number;
  errorMessage?: string;
}

export interface BundleFinding extends BaseFinding {
  category: "bundle-size";
  filePath: string;
  sizeBytes: number;
  sizeFormatted: string;
  isOverBudget: boolean;
  budgetBytes?: number;
}

export interface SecurityFinding extends BaseFinding {
  category: "security";
  vulnerabilityType:
    | "xss"
    | "sensitive-data-exposure"
    | "cors-misconfiguration"
    | "insecure-randomness"
    | "dom-manipulation"
    | "eval-usage"
    | "innerHTML-usage";
  location?: string;
  codeSnippet?: string;
}

export type ScanFinding = ApiHealthFinding | BundleFinding | SecurityFinding;

export interface ApiEndpointConfig {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  expectedStatus: number[];
  timeoutMs: number;
  headers?: Record<string, string>;
  body?: unknown;
  description?: string;
}

export interface ApiHealthCheckResult {
  endpoint: string;
  method: string;
  isHealthy: boolean;
  statusCode: number | null;
  responseTimeMs: number;
  errorMessage: string | null;
  retries: number;
  timestamp: string;
}

export interface ApiHealthScanResult {
  scanType: "api-health";
  startTime: string;
  endTime: string;
  durationMs: number;
  totalEndpoints: number;
  healthyEndpoints: number;
  unhealthyEndpoints: number;
  results: ApiHealthCheckResult[];
  findings: ApiHealthFinding[];
}

export interface BundleChunkInfo {
  name: string;
  path: string;
  sizeBytes: number;
  sizeFormatted: string;
  type: "js" | "css" | "other";
  isEntry: boolean;
  isDynamic: boolean;
}

export interface BundleAnalysisResult {
  scanType: "bundle-analysis";
  startTime: string;
  endTime: string;
  durationMs: number;
  totalSizeBytes: number;
  totalSizeFormatted: string;
  chunkCount: number;
  chunks: BundleChunkInfo[];
  recommendations: string[];
  findings: BundleFinding[];
  buildOutputExists: boolean;
}

export interface SecurityCheckResult {
  checkName: string;
  passed: boolean;
  severity: Severity;
  description: string;
  recommendation: string;
  location?: string;
  codeSnippet?: string;
}

export interface SecurityScanResult {
  scanType: "security";
  startTime: string;
  endTime: string;
  durationMs: number;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  results: SecurityCheckResult[];
  findings: SecurityFinding[];
}

export interface ScanReport {
  version: string;
  generatedAt: string;
  environment: string;
  frontendUrl?: string;
  apiBaseUrl?: string;
  apiHealth?: ApiHealthScanResult;
  bundleAnalysis?: BundleAnalysisResult;
  security?: SecurityScanResult;
  summary: {
    totalFindings: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    infoCount: number;
  };
}

export interface ScanOptions {
  includeApiHealth: boolean;
  includeBundle: boolean;
  includeSecurity: boolean;
  apiEndpoints?: ApiEndpointConfig[];
  bundleBudgetBytes?: number;
  outputFormat: "json" | "pretty";
  outputFile?: string;
}

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
};

export const DEFAULT_BUNDLE_BUDGET_BYTES = 500 * 1024;

export const DEFAULT_API_ENDPOINTS: ApiEndpointConfig[] = [
  {
    url: "/api/v1/health",
    method: "GET",
    expectedStatus: [200, 503],
    timeoutMs: 5000,
    description: "Health probe",
  },
  {
    url: "/api/v1/public/homepage",
    method: "GET",
    expectedStatus: [200],
    timeoutMs: 10000,
    description: "Homepage API (required; 404 is a failure)",
  },
  {
    url: "/api/v1/public/navigation",
    method: "GET",
    expectedStatus: [200],
    timeoutMs: 5000,
    description: "Navigation API (required)",
  },
  {
    url: "/api/v1/public/posts",
    method: "GET",
    expectedStatus: [200],
    timeoutMs: 5000,
    description: "Posts listing API",
  },
];
