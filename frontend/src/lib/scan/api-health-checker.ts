import { getBackendOrigin } from "@/lib/api-config";

import {
  ApiEndpointConfig,
  ApiHealthCheckResult,
  ApiHealthFinding,
  ApiHealthScanResult,
  DEFAULT_API_ENDPOINTS,
  DEFAULT_RETRY_CONFIG,
  RetryConfig,
  Severity,
} from "./types";

function generateFindingId(): string {
  return `api-health-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function resolveApiUrl(endpointPath: string, baseUrl?: string): string {
  // Endpoints are absolute paths like "/api/v1/public/navigation", so the
  // base must be the backend ORIGIN — not BACKEND_API_BASE_URL (which already
  // carries the "/api/v1/public" suffix and would double-prefix). Default to
  // the canonical derived origin when no explicit base is provided.
  const base = baseUrl ?? getBackendOrigin();
  const normalizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const normalizedPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
  return `${normalizedBase}${normalizedPath}`;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function calculateBackoffDelay(attempt: number, config: RetryConfig): number {
  const delay = config.baseDelayMs * Math.pow(config.backoffMultiplier, attempt);
  return Math.min(delay, config.maxDelayMs);
}

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  retryConfig: RetryConfig
): Promise<{ response: Response | null; retries: number; error: Error | null }> {
  let lastError: Error | null = null;
  let retries = 0;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return { response, retries: attempt, error: null };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      retries = attempt;

      if (attempt < retryConfig.maxRetries) {
        const delay = calculateBackoffDelay(attempt, retryConfig);
        await sleep(delay);
      }
    }
  }

  clearTimeout(timeoutId);
  return { response: null, retries, error: lastError };
}

async function checkEndpoint(
  endpoint: ApiEndpointConfig,
  baseUrl?: string,
  retryConfig: RetryConfig = DEFAULT_RETRY_CONFIG
): Promise<ApiHealthCheckResult> {
  const startTime = performance.now();
  const url = resolveApiUrl(endpoint.url, baseUrl);
  const timestamp = new Date().toISOString();

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...endpoint.headers,
  };

  const requestOptions: RequestInit = {
    method: endpoint.method,
    headers,
  };

  if (endpoint.body && ["POST", "PUT", "PATCH"].includes(endpoint.method)) {
    requestOptions.body = JSON.stringify(endpoint.body);
  }

  const { response, retries, error } = await fetchWithRetry(
    url,
    requestOptions,
    endpoint.timeoutMs,
    retryConfig
  );

  const endTime = performance.now();
  const responseTimeMs = Math.round(endTime - startTime);

  if (error) {
    return {
      endpoint: url,
      method: endpoint.method,
      isHealthy: false,
      statusCode: null,
      responseTimeMs,
      errorMessage: error.message,
      retries,
      timestamp,
    };
  }

  const statusCode = response?.status ?? null;
  const isExpectedStatus = statusCode !== null && endpoint.expectedStatus.includes(statusCode);

  let errorMessage: string | null = null;
  if (!isExpectedStatus) {
    errorMessage = `Unexpected status code: ${statusCode}. Expected: ${endpoint.expectedStatus.join(", ")}`;
  }

  return {
    endpoint: url,
    method: endpoint.method,
    isHealthy: isExpectedStatus,
    statusCode,
    responseTimeMs,
    errorMessage,
    retries,
    timestamp,
  };
}

function resultToFinding(result: ApiHealthCheckResult): ApiHealthFinding | null {
  if (result.isHealthy) {
    return null;
  }

  let severity = Severity.High;
  if (result.statusCode === null) {
    severity = Severity.Critical;
  } else if (result.statusCode && result.statusCode >= 500) {
    severity = Severity.High;
  } else if (result.statusCode && result.statusCode >= 400) {
    severity = Severity.Medium;
  }

  return {
    id: generateFindingId(),
    severity,
    category: "api-health",
    title: `API endpoint unhealthy: ${result.endpoint}`,
    description: result.errorMessage ?? `Endpoint returned status ${result.statusCode}`,
    recommendation: "Check the API endpoint availability and response format. Verify network connectivity and server logs.",
    timestamp: result.timestamp,
    endpoint: result.endpoint,
    statusCode: result.statusCode ?? undefined,
    responseTimeMs: result.responseTimeMs,
    errorMessage: result.errorMessage ?? undefined,
  };
}

function checkResponseTime(result: ApiHealthCheckResult): ApiHealthFinding | null {
  const slowThresholdMs = 2000;
  const verySlowThresholdMs = 5000;

  if (result.responseTimeMs < slowThresholdMs) {
    return null;
  }

  const severity = result.responseTimeMs >= verySlowThresholdMs ? Severity.High : Severity.Medium;

  return {
    id: generateFindingId(),
    severity,
    category: "api-health",
    title: `Slow API response: ${result.endpoint}`,
    description: `Response time was ${result.responseTimeMs}ms, which exceeds the ${slowThresholdMs}ms threshold`,
    recommendation: "Consider optimizing the endpoint, adding caching, or investigating database queries.",
    timestamp: result.timestamp,
    endpoint: result.endpoint,
    statusCode: result.statusCode ?? undefined,
    responseTimeMs: result.responseTimeMs,
  };
}

export async function runApiHealthScan(
  endpoints: ApiEndpointConfig[] = DEFAULT_API_ENDPOINTS,
  options?: {
    baseUrl?: string;
    retryConfig?: RetryConfig;
  }
): Promise<ApiHealthScanResult> {
  const startTime = new Date().toISOString();
  const startPerformance = performance.now();

  const results: ApiHealthCheckResult[] = [];
  const findings: ApiHealthFinding[] = [];

  for (const endpoint of endpoints) {
    const result = await checkEndpoint(
      endpoint,
      options?.baseUrl,
      options?.retryConfig ?? DEFAULT_RETRY_CONFIG
    );
    results.push(result);

    const healthFinding = resultToFinding(result);
    if (healthFinding) {
      findings.push(healthFinding);
    }

    const performanceFinding = checkResponseTime(result);
    if (performanceFinding) {
      findings.push(performanceFinding);
    }
  }

  const endPerformance = performance.now();
  const endTime = new Date().toISOString();

  return {
    scanType: "api-health",
    startTime,
    endTime,
    durationMs: Math.round(endPerformance - startPerformance),
    totalEndpoints: endpoints.length,
    healthyEndpoints: results.filter((r) => r.isHealthy).length,
    unhealthyEndpoints: results.filter((r) => !r.isHealthy).length,
    results,
    findings,
  };
}

export { resolveApiUrl, formatBytes };
export type { ApiEndpointConfig as ApiEndpointConfigType };
