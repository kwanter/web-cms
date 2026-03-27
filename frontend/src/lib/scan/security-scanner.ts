import {
  SecurityCheckResult,
  SecurityFinding,
  SecurityScanResult,
  Severity,
} from "./types";

function generateFindingId(): string {
  return `security-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

const XSS_PATTERNS = [
  {
    pattern: /innerHTML\s*=/gi,
    name: "innerHTML assignment",
    severity: Severity.High,
    description: "Direct innerHTML assignment can lead to XSS vulnerabilities if user input is not sanitized.",
    recommendation: "Use textContent instead of innerHTML, or sanitize input with a library like DOMPurify.",
  },
  {
    pattern: /dangerouslySetInnerHTML/gi,
    name: "dangerouslySetInnerHTML",
    severity: Severity.High,
    description: "React's dangerouslySetInnerHTML can introduce XSS if content is not sanitized.",
    recommendation: "Avoid dangerouslySetInnerHTML when possible. If required, sanitize content with DOMPurify.",
  },
  {
    pattern: /document\.write\s*\(/gi,
    name: "document.write",
    severity: Severity.Critical,
    description: "document.write can lead to XSS and should never be used with untrusted content.",
    recommendation: "Remove document.write and use safe DOM manipulation methods.",
  },
  {
    pattern: /eval\s*\(/gi,
    name: "eval() usage",
    severity: Severity.Critical,
    description: "eval() executes arbitrary code and is a major security risk.",
    recommendation: "Replace eval() with safer alternatives like JSON.parse() for data parsing.",
  },
  {
    pattern: /new\s+Function\s*\(/gi,
    name: "Function constructor",
    severity: Severity.High,
    description: "The Function constructor is similar to eval() and can execute arbitrary code.",
    recommendation: "Avoid dynamic code execution. Refactor to use static functions.",
  },
  {
    pattern: /setTimeout\s*\(\s*["'`]/gi,
    name: "setTimeout with string",
    severity: Severity.High,
    description: "setTimeout with string argument executes code similar to eval().",
    recommendation: "Pass a function reference instead of a string to setTimeout.",
  },
  {
    pattern: /setInterval\s*\(\s*["'`]/gi,
    name: "setInterval with string",
    severity: Severity.High,
    description: "setInterval with string argument executes code similar to eval().",
    recommendation: "Pass a function reference instead of a string to setInterval.",
  },
];

const SENSITIVE_DATA_PATTERNS = [
  {
    pattern: /password\s*[:=]\s*["'`][^"'`]+["'`]/gi,
    name: "Hardcoded password",
    severity: Severity.Critical,
    description: "Hardcoded password detected in source code.",
    recommendation: "Remove hardcoded credentials and use environment variables.",
  },
  {
    pattern: /api[_-]?key\s*[:=]\s*["'`][^"'`]+["'`]/gi,
    name: "Hardcoded API key",
    severity: Severity.Critical,
    description: "Hardcoded API key detected in source code.",
    recommendation: "Move API keys to environment variables or a secure vault.",
  },
  {
    pattern: /secret[_-]?key\s*[:=]\s*["'`][^"'`]+["'`]/gi,
    name: "Hardcoded secret key",
    severity: Severity.Critical,
    description: "Hardcoded secret key detected in source code.",
    recommendation: "Use environment variables for secrets.",
  },
  {
    pattern: /private[_-]?key\s*[:=]\s*["'`][^"'`]+["'`]/gi,
    name: "Hardcoded private key",
    severity: Severity.Critical,
    description: "Hardcoded private key detected in source code.",
    recommendation: "Never commit private keys. Use secure key management.",
  },
  {
    pattern: /token\s*[:=]\s*["'`][a-zA-Z0-9_-]{20,}["'`]/gi,
    name: "Hardcoded token",
    severity: Severity.High,
    description: "Potential hardcoded authentication token detected.",
    recommendation: "Store tokens securely and retrieve at runtime.",
  },
  {
    pattern: /Bearer\s+[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/gi,
    name: "Hardcoded JWT",
    severity: Severity.Critical,
    description: "Hardcoded JWT token detected in source code.",
    recommendation: "Remove JWT tokens from source code immediately.",
  },
];

const INSECURE_PATTERNS = [
  {
    pattern: /http:\/\/(?!localhost|127\.0\.0\.1)/gi,
    name: "HTTP URL (not localhost)",
    severity: Severity.Medium,
    description: "HTTP URL detected which transmits data unencrypted.",
    recommendation: "Use HTTPS URLs in production code.",
  },
  {
    pattern: /Math\.random\(\)/gi,
    name: "Math.random() for security",
    severity: Severity.Low,
    description: "Math.random() is not cryptographically secure.",
    recommendation: "Use crypto.getRandomValues() for security-sensitive random numbers.",
  },
  {
    pattern: /localStorage\.setItem\s*\(\s*["'`](?:token|auth|password|secret)/gi,
    name: "Sensitive data in localStorage",
    severity: Severity.Medium,
    description: "Storing sensitive data in localStorage is vulnerable to XSS attacks.",
    recommendation: "Use httpOnly cookies or secure session storage for sensitive data.",
  },
  {
    pattern: /sessionStorage\.setItem\s*\(\s*["'`](?:token|auth|password|secret)/gi,
    name: "Sensitive data in sessionStorage",
    severity: Severity.Medium,
    description: "Storing sensitive data in sessionStorage is vulnerable to XSS attacks.",
    recommendation: "Use httpOnly cookies for authentication tokens.",
  },
];

function checkPattern(
  content: string,
  pattern: {
    pattern: RegExp;
    name: string;
    severity: Severity;
    description: string;
    recommendation: string;
  },
  filePath?: string
): SecurityCheckResult[] {
  const results: SecurityCheckResult[] = [];
  const lines = content.split("\n");

  const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
  let match = regex.exec(content);

  while (match !== null) {
    const matchedText = match[0];
    const matchIndex = match.index;

    let lineNumber = 1;
    let currentIndex = 0;
    for (let i = 0; i < lines.length; i++) {
      if (currentIndex + lines[i].length >= matchIndex) {
        lineNumber = i + 1;
        break;
      }
      currentIndex += lines[i].length + 1;
    }

    const startLine = Math.max(0, lineNumber - 2);
    const endLine = Math.min(lines.length, lineNumber + 2);
    const codeSnippet = lines
      .slice(startLine, endLine)
      .map((line, idx) => `${startLine + idx + 1}: ${line}`)
      .join("\n");

    results.push({
      checkName: pattern.name,
      passed: false,
      severity: pattern.severity,
      description: pattern.description,
      recommendation: pattern.recommendation,
      location: filePath ? `${filePath}:${lineNumber}` : `line ${lineNumber}`,
      codeSnippet,
    });

    match = regex.exec(content);
  }

  return results;
}

function checkCorsConfiguration(content: string, filePath?: string): SecurityCheckResult[] {
  const results: SecurityCheckResult[] = [];

  const corsPattern = /Access-Control-Allow-Origin\s*[:=]\s*["'`]\*["'`]/gi;
  const match = corsPattern.exec(content);

  if (match) {
    results.push({
      checkName: "CORS wildcard",
      passed: false,
      severity: Severity.High,
      description: "CORS configured to allow all origins (*) which can be exploited by malicious websites.",
      recommendation: "Specify allowed origins explicitly instead of using wildcard.",
      location: filePath,
      codeSnippet: match[0],
    });
  }

  const credentialsPattern = /Access-Control-Allow-Credentials\s*[:=]\s*true/gi;
  const wildcardWithCredentials = corsPattern.test(content) && credentialsPattern.test(content);

  if (wildcardWithCredentials) {
    results.push({
      checkName: "CORS misconfiguration",
      passed: false,
      severity: Severity.Critical,
      description: "CORS wildcard with credentials enabled is a critical security vulnerability.",
      recommendation: "Never use wildcard origin when credentials are enabled.",
      location: filePath,
    });
  }

  return results;
}

function checkReactSecurityPatterns(content: string, filePath?: string): SecurityCheckResult[] {
  const results: SecurityCheckResult[] = [];

  const hrefPattern = /href\s*=\s*\{[^}]*\+/gi;
  const match = hrefPattern.exec(content);

  if (match) {
    results.push({
      checkName: "Dynamic href",
      passed: false,
      severity: Severity.Medium,
      description: "Dynamic href construction detected which could lead to XSS if user input is involved.",
      recommendation: "Sanitize URL inputs and validate protocols (only allow https:, mailto:, tel:).",
      location: filePath,
      codeSnippet: match[0],
    });
  }

  const srcDocPattern = /srcDoc\s*=/gi;
  if (srcDocPattern.test(content)) {
    results.push({
      checkName: "srcDoc attribute",
      passed: false,
      severity: Severity.High,
      description: "srcDoc attribute on iframe can lead to XSS if content is not sanitized.",
      recommendation: "Avoid srcDoc or ensure content is properly sanitized.",
      location: filePath,
    });
  }

  return results;
}

function checkNextJsSecurity(content: string, filePath?: string): SecurityCheckResult[] {
  const results: SecurityCheckResult[] = [];

  if (content.includes("NEXT_PUBLIC_")) {
    const publicEnvPattern = /NEXT_PUBLIC_[A-Z_]+\s*[:=]/g;
    const matches = content.match(publicEnvPattern);

    if (matches && matches.length > 0) {
      results.push({
        checkName: "NEXT_PUBLIC_ usage",
        passed: true,
        severity: Severity.Info,
        description: "NEXT_PUBLIC_ environment variables are exposed to the client. Ensure they don't contain secrets.",
        recommendation: "Only use NEXT_PUBLIC_ for non-sensitive configuration.",
        location: filePath,
      });
    }
  }

  if (content.includes("getServerSideProps") || content.includes("getStaticProps")) {
    if (content.includes("password") || content.includes("secret") || content.includes("token")) {
      results.push({
        checkName: "Sensitive data in props",
        passed: false,
        severity: Severity.High,
        description: "Potential sensitive data being passed through page props.",
        recommendation: "Never pass secrets to client components. Keep sensitive data server-side.",
        location: filePath,
      });
    }
  }

  return results;
}

export async function runSecurityScan(
  sourceContent: string,
  filePath?: string
): Promise<SecurityScanResult> {
  const startTime = new Date().toISOString();
  const startPerformance = performance.now();

  const results: SecurityCheckResult[] = [];

  for (const pattern of XSS_PATTERNS) {
    const patternResults = checkPattern(sourceContent, pattern, filePath);
    results.push(...patternResults);
  }

  for (const pattern of SENSITIVE_DATA_PATTERNS) {
    const patternResults = checkPattern(sourceContent, pattern, filePath);
    results.push(...patternResults);
  }

  for (const pattern of INSECURE_PATTERNS) {
    const patternResults = checkPattern(sourceContent, pattern, filePath);
    results.push(...patternResults);
  }

  const corsResults = checkCorsConfiguration(sourceContent, filePath);
  results.push(...corsResults);

  const reactResults = checkReactSecurityPatterns(sourceContent, filePath);
  results.push(...reactResults);

  const nextJsResults = checkNextJsSecurity(sourceContent, filePath);
  results.push(...nextJsResults);

  const findings: SecurityFinding[] = results
    .filter((r) => !r.passed)
    .map((result) => ({
      id: generateFindingId(),
      severity: result.severity,
      category: "security" as const,
      title: result.checkName,
      description: result.description,
      recommendation: result.recommendation,
      timestamp: new Date().toISOString(),
      vulnerabilityType: mapToVulnerabilityType(result.checkName),
      location: result.location,
      codeSnippet: result.codeSnippet,
    }));

  const endPerformance = performance.now();
  const endTime = new Date().toISOString();

  return {
    scanType: "security",
    startTime,
    endTime,
    durationMs: Math.round(endPerformance - startPerformance),
    totalChecks: results.length,
    passedChecks: results.filter((r) => r.passed).length,
    failedChecks: results.filter((r) => !r.passed).length,
    results,
    findings,
  };
}

function mapToVulnerabilityType(
  checkName: string
): SecurityFinding["vulnerabilityType"] {
  const mapping: Record<string, SecurityFinding["vulnerabilityType"]> = {
    "innerHTML assignment": "innerHTML-usage",
    dangerouslySetInnerHTML: "innerHTML-usage",
    "document.write": "dom-manipulation",
    "eval() usage": "eval-usage",
    "Function constructor": "eval-usage",
    "setTimeout with string": "eval-usage",
    "setInterval with string": "eval-usage",
    "Hardcoded password": "sensitive-data-exposure",
    "Hardcoded API key": "sensitive-data-exposure",
    "Hardcoded secret key": "sensitive-data-exposure",
    "Hardcoded private key": "sensitive-data-exposure",
    "Hardcoded token": "sensitive-data-exposure",
    "Hardcoded JWT": "sensitive-data-exposure",
    "CORS wildcard": "cors-misconfiguration",
    "CORS misconfiguration": "cors-misconfiguration",
    "Math.random() for security": "insecure-randomness",
    "Dynamic href": "xss",
    "srcDoc attribute": "xss",
  };

  return mapping[checkName] ?? "xss";
}

export async function scanMultipleFiles(
  files: Array<{ path: string; content: string }>
): Promise<SecurityScanResult> {
  const startTime = new Date().toISOString();
  const startPerformance = performance.now();

  const allResults: SecurityCheckResult[] = [];
  const allFindings: SecurityFinding[] = [];

  for (const file of files) {
    const fileResult = await runSecurityScan(file.content, file.path);
    allResults.push(...fileResult.results);
    allFindings.push(...fileResult.findings);
  }

  const endPerformance = performance.now();
  const endTime = new Date().toISOString();

  return {
    scanType: "security",
    startTime,
    endTime,
    durationMs: Math.round(endPerformance - startPerformance),
    totalChecks: allResults.length,
    passedChecks: allResults.filter((r) => r.passed).length,
    failedChecks: allResults.filter((r) => !r.passed).length,
    results: allResults,
    findings: allFindings,
  };
}

export {
  XSS_PATTERNS,
  SENSITIVE_DATA_PATTERNS,
  INSECURE_PATTERNS,
};
