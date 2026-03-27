# OWASP ZAP Baseline Scan

**Scan Date:** 2026-03-27  
**Phase:** 3.4 - Security Scanning  
**Scope:** Automated Security Vulnerability Scan

---

## 1. OWASP ZAP Overview

OWASP ZAP (Zed Attack Proxy) is an open-source web application security scanner that:
- Automatically finds security vulnerabilities
- Provides both automated and manual testing capabilities
- Supports spidering, active scanning, and passive scanning
- Generates comprehensive security reports

### Scan Types
| Type | Description | Duration |
|------|-------------|----------|
| **Baseline Scan** | Passive scan only, no attacks | ~5-15 min |
| **Full Scan** | Active attacks on found URLs | ~30-60 min |
| **API Scan** | Specialized for API endpoints | ~10-30 min |

---

## 2. Docker Availability

| Check | Result |
|-------|--------|
| Docker Installed | ✅ Yes |
| Docker Path | `/usr/local/bin/docker` |
| Docker Compose | Available |

### Verify Docker
```bash
docker --version
docker run --rm hello-world
```

---

## 3. OWASP ZAP Scan Commands

### 3.1 Baseline Scan (Recommended First)

#### Against Local Backend
```bash
docker run -t owasp/zap2docker-stable zap-baseline.py \
  -t http://host.docker.internal:8000 \
  -r zap-baseline-report.html
```

#### Against API Only
```bash
docker run -t owasp/zap2docker-stable zap-api-scan.py \
  -t http://host.docker.internal:8000/api/v1/public \
  -f openapi \
  -r zap-api-report.html
```

### 3.2 Full Active Scan (Use with Caution)

```bash
docker run -t owasp/zap2docker-stable zap-full-scan.py \
  -t http://host.docker.internal:8000 \
  -r zap-full-report.html \
  -a  # Include alpha rules
```

### 3.3 Scan with Authentication

If the admin panel or authenticated endpoints need testing:

```bash
docker run -t owasp/zap2docker-stable zap-baseline.py \
  -t http://host.docker.internal:8000 \
  -r zap-auth-report.html \
  --hook=/zap/wrk/auth_hook.py
```

---

## 4. Complete Scan Script

### `run-zap-scan.sh`
```bash
#!/bin/bash

# OWASP ZAP Scan Script for Web CMS
# Usage: ./run-zap-scan.sh [target-url]

TARGET_URL="${1:-http://host.docker.internal:8000}"
REPORT_DIR="./zap-reports"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p "$REPORT_DIR"

echo "=== OWASP ZAP Security Scan ==="
echo "Target: $TARGET_URL"
echo "Timestamp: $TIMESTAMP"
echo ""

# Pull latest ZAP image
echo "[1/4] Pulling OWASP ZAP image..."
docker pull owasp/zap2docker-stable:latest

# Run Baseline Scan
echo "[2/4] Running Baseline Scan..."
docker run --rm \
  -v "$(pwd)/$REPORT_DIR:/zap/wrk:rw" \
  -t owasp/zap2docker-stable:latest \
  zap-baseline.py \
  -t "$TARGET_URL" \
  -r "zap-baseline-$TIMESTAMP.html" \
  -w "zap-baseline-$TIMESTAMP.md" \
  -J "zap-baseline-$TIMESTAMP.json" \
  -g gen.conf \
  -n context.conf \
  -x zap-results.xml || true

# Run API Scan if OpenAPI spec available
echo "[3/4] Running API Scan..."
docker run --rm \
  -v "$(pwd)/$REPORT_DIR:/zap/wrk:rw" \
  -t owasp/zap2docker-stable:latest \
  zap-api-scan.py \
  -t "$TARGET_URL/api/v1/public" \
  -f openapi \
  -r "zap-api-$TIMESTAMP.html" \
  -J "zap-api-$TIMESTAMP.json" \
  -x zap-api-results.xml || true

echo "[4/4] Scan Complete!"
echo ""
echo "Reports generated in: $REPORT_DIR/"
echo "  - zap-baseline-$TIMESTAMP.html"
echo "  - zap-baseline-$TIMESTAMP.json"
echo "  - zap-api-$TIMESTAMP.html"
echo "  - zap-api-$TIMESTAMP.json"
```

---

## 5. ZAP Configuration Files

### `zap-options.conf`
```
# ZAP Scan Options
# Maximum depth to crawl
maxDepth=5

# Maximum children to crawl
maxChildren=1000

# Context name
context=WebCMS

# Alert filters
alertFilters=\
  {"alertid": "40012", "newrisk": "False Positive"},\
  {"alertid": "40014", "newrisk": "Low"}
```

### Alert Filters to Consider
| Alert ID | Description | Recommended Action |
|----------|-------------|-------------------|
| 40012 | Cross Domain Script Inclusion | Review if intentional |
| 40014 | Cross Domain Misconfiguration | Review CORS settings |
| 40016 | Web Browser XSS Protection | Modern browsers handle this |
| 40017 | Cross Domain JavaScript Source File | Review if intentional |
| 40018 | SQL Injection | Must fix if found |
| 40019 | SQL Injection MySQL | Must fix if found |
| 40020 | SQL Injection Hypersonic | Must fix if found |
| 40021 | SQL Injection Oracle | Must fix if found |
| 40022 | SQL Injection PostgreSQL | Must fix if found |
| 40024 | SQL Injection SQLite | Must fix if found |
| 40026 | Cross Site Scripting (Reflected) | Must fix if found |
| 40027 | Cross Site Scripting (Persistent) | Must fix if found |
| 90022 | Application Error Disclosure | Review error handling |

---

## 6. Target Application Endpoints

### Public API Endpoints (Low Risk to Scan)
- `GET /api/v1/public/navigation`
- `GET /api/v1/public/homepage`
- `GET /api/v1/public/posts`
- `GET /api/v1/public/posts/{slug}`
- `GET /api/v1/public/pages/{slug}`
- `GET /api/v1/public/search`

### Admin Endpoints (High Risk - Scan with Care)
- `GET|POST /admin/*` - Filament admin panel
- `GET|POST /admin/login` - Authentication

### Write Operations (Use Read-Only Mode)
- `POST /api/v1/public/visitors` - Visitor tracking

---

## 7. Running the Scan

### Prerequisites
1. Backend server must be running:
   ```bash
   cd backend && php artisan serve
   ```

2. Frontend server (optional, for full-site scan):
   ```bash
   cd frontend && npm run dev
   ```

### Execute Scan
```bash
# Make script executable
chmod +x run-zap-scan.sh

# Run against local backend
./run-zap-scan.sh http://host.docker.internal:8000

# Run against frontend
./run-zap-scan.sh http://host.docker.internal:3000
```

### View Results
```bash
# Open HTML report
open zap-reports/zap-baseline-*.html

# Or view JSON summary
cat zap-reports/zap-baseline-*.json | jq '.site[0].alerts[] | {name: .name, risk: .riskdesc}'
```

---

## 8. Expected Scan Duration

| Scan Type | URLs | Duration |
|-----------|------|----------|
| Baseline (Public API) | ~15 | 5-10 min |
| Baseline (Full Site) | ~50 | 10-15 min |
| Full Scan (Public API) | ~15 | 20-30 min |
| Full Scan (Full Site) | ~50 | 45-60 min |

---

## 9. Interpreting Results

### Risk Levels
| Level | Color | Action Required |
|-------|-------|-----------------|
| High | 🔴 Red | Immediate fix required |
| Medium | 🟡 Yellow | Fix in next sprint |
| Low | 🟢 Green | Address when convenient |
| Informational | 🔵 Blue | Review for best practices |
| False Positive | ⚪ White | Mark and exclude |

### Common Findings in Laravel Apps
| Issue | Likelihood | Fix |
|-------|------------|-----|
| Missing CSRF on API | High (Expected) | APIs use tokens, not CSRF |
| X-Frame-Options missing | Medium | Add middleware |
| X-Content-Type-Options | Medium | Add middleware |
| Strict-Transport-Security | Low | Production-only header |
| Cookie flags | Medium | Configure in `config/session.php` |

---

## 10. CI/CD Integration

### GitHub Actions Example
```yaml
name: Security Scan

on:
  schedule:
    - cron: '0 0 * * 0'  # Weekly
  workflow_dispatch:

jobs:
  zap-scan:
    runs-on: ubuntu-latest
    steps:
      - name: Start application
        run: |
          cd backend
          php artisan serve &
          sleep 5

      - name: Run ZAP Baseline Scan
        uses: zaproxy/action-baseline@v0.7.0
        with:
          target: 'http://localhost:8000'
          rules_file_name: '.zap/rules.tsv'
          cmd_options: '-a'

      - name: Upload results
        uses: actions/upload-artifact@v3
        with:
          name: zap-report
          path: report_*.html
```

---

## 11. Summary

| Requirement | Status |
|-------------|--------|
| Docker Available | ✅ Yes |
| OWASP ZAP Image | ⏳ Ready to pull |
| Target Running | ❌ No (server offline) |
| Scan Script | ✅ Documented above |

### Immediate Actions
1. Start backend server
2. Pull ZAP image: `docker pull owasp/zap2docker-stable`
3. Run baseline scan
4. Review and address findings
5. Schedule regular scans in CI/CD

### References
- [OWASP ZAP Documentation](https://www.zaproxy.org/docs/)
- [ZAP Baseline Scan](https://www.zaproxy.org/docs/docker/baseline-scan/)
- [ZAP API Scan](https://www.zaproxy.org/docs/docker/api-scan/)
