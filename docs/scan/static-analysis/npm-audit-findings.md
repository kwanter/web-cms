# npm Audit Findings

**Scan Date:** 2026-03-27  
**Command:** `npm audit`

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Moderate | 10 |
| Low | 0 |
| **Total** | **12** |

## Vulnerabilities

### High Severity (2)

#### 1. flatted <=3.4.1
- **CVE:** GHSA-rf6f-7fwh-wjgh
- **Issue:** Prototype Pollution via parse() in NodeJS flatted
- **Fix:** `npm audit fix`

#### 2. picomatch <=2.3.1 || 4.0.0 - 4.0.3
- **CVE:** GHSA-c2c7-rcm5-vvqj, GHSA-3v7f-55p6-f55p
- **Issue:** ReDoS vulnerability via extglob quantifiers; Method Injection in POSIX Character Classes
- **Fix:** `npm audit fix`
- **Affected Paths:**
  - node_modules/picomatch
  - node_modules/tinyglobby/node_modules/picomatch
  - node_modules/vite/node_modules/picomatch
  - node_modules/vitest/node_modules/picomatch

### Moderate Severity (10)

#### 3. brace-expansion <5.0.5
- **CVE:** GHSA-f886-m6hf-6m8v
- **Issue:** Zero-step sequence causes process hang and memory exhaustion
- **Fix:** `npm audit fix --force` (breaking change to eslint@10.1.0)

#### 4-10. next 16.0.0-beta.0 - 16.1.6 (Multiple CVEs)
- **CVEs:**
  - GHSA-ggv3-7p47-pfv8: HTTP request smuggling in rewrites
  - GHSA-3x4c-7xq6-9pq8: Unbounded next/image disk cache growth
  - GHSA-h27x-g6w4-24gq: Unbounded postponed resume buffering DoS
  - GHSA-mq59-m269-xvcx: null origin bypass Server Actions CSRF
  - GHSA-jcc7-9wpm-mj36: null origin bypass dev HMR websocket CSRF
- **Fix:** `npm audit fix`

## Recommendations

1. **Immediate:** Run `npm audit fix` to address non-breaking fixes (flatted, picomatch, next)
2. **Planned:** Evaluate `npm audit fix --force` for brace-expansion (requires eslint major version upgrade)
3. **Monitor:** Track Next.js security advisories for production deployments
