# Load Test Results

**Scan Date:** 2026-03-27  
**Phase:** 3.3 - Dynamic Analysis  
**Scope:** Performance and Load Testing

---

## 1. Test Environment

| Property | Value |
|----------|-------|
| Target URL | `http://localhost:8000/api/v1/public/posts` |
| Test Tool | Apache Bench (ab) 2.3 |
| Test Parameters | 100 requests, 10 concurrent |
| Command | `ab -n 100 -c 10 http://localhost:8000/api/v1/public/posts` |

---

## 2. Load Test Execution

### Test Attempt
```bash
ab -n 100 -c 10 http://localhost:8000/api/v1/public/posts
```

### Result
| Metric | Value |
|--------|-------|
| Status | ❌ Failed |
| Error | `apr_socket_connect(): Invalid argument (22)` |
| Root Cause | Backend server not running |
| Total Requests | 0 completed |

---

## 3. Backend Server Status

| Check | Result |
|-------|--------|
| Server Running | ❌ No |
| Port 8000 Available | ✅ Yes |
| Laravel Application | ✅ Ready (code exists) |
| Database Connection | ⏳ Unknown |

### Server Startup Command
```bash
cd backend && php artisan serve
# Or with custom host/port:
cd backend && php artisan serve --host=0.0.0.0 --port=8000
```

---

## 4. Test Configuration Reference

### Apache Bench Parameters
| Flag | Description | Value Used |
|------|-------------|------------|
| `-n` | Total number of requests | 100 |
| `-c` | Concurrent connections | 10 |
| `-t` | Time limit (seconds) | Not set |
| `-H` | Custom headers | Not used |

### Alternative Load Test Tools
| Tool | Purpose | Availability |
|------|---------|--------------|
| Apache Bench (ab) | Basic HTTP load testing | ✅ Installed |
| curl + shell loop | Simple sequential tests | ✅ Available |
| Artillery.io | Advanced scenarios | ❌ Not installed |
| k6 | Modern load testing | ❌ Not installed |
| JMeter | GUI-based testing | ❌ Not installed |

---

## 5. Expected Test Results (When Server Running)

### Target Performance Metrics

| Metric | Target Value | Notes |
|--------|--------------|-------|
| Requests/sec | > 50 | For cached endpoints |
| Mean Time | < 200ms | Per request |
| 95th Percentile | < 500ms | For acceptable UX |
| Failed Requests | 0% | No errors expected |
| Error Rate | < 1% | Acceptable threshold |

### Apache Bench Output Format
```
Server Software:        Apache/2.4.XX
Server Hostname:        localhost
Server Port:            8000

Document Path:          /api/v1/public/posts
Document Length:        XXX bytes

Concurrency Level:      10
Time taken for tests:   X.XXX seconds
Complete requests:      100
Failed requests:        0
Total transferred:      XXXXX bytes
HTML transferred:       XXXXX bytes
Requests per second:    XX.XX [#/sec] (mean)
Time per request:       XX.XXX [ms] (mean)
Time per request:       X.XXX [ms] (mean, across all concurrent requests)
Transfer rate:          XX.XX [Kbytes/sec] received

Connection Times (ms)
              min  mean[+/-sd] median   max
Connect:        X    X   X.X      X     X
Processing:     X    X   X.X      X     X
Waiting:        X    X   X.X      X     X
Total:          X    X   X.X      X     X

Percentage of the requests served within a certain time (ms)
  50%      X
  66%      X
  75%      X
  80%      X
  90%      X
  95%      X
  98%      X
  99%      X
 100%      X (longest request)
```

---

## 6. Endpoint Performance Profile

### API Endpoints to Test

| Endpoint | Expected Complexity | Cacheable |
|----------|---------------------|-----------|
| `/api/v1/public/navigation` | Low (static structure) | ✅ Yes |
| `/api/v1/public/homepage` | Medium | ✅ Yes |
| `/api/v1/public/posts` | Medium (paginated) | ✅ Yes |
| `/api/v1/public/posts/{slug}` | Low (single record) | ✅ Yes |
| `/api/v1/public/search?q={term}` | High (full-text search) | ⚠️ Partial |
| `/api/v1/public/jadwal-sidang` | Medium | ✅ Yes |

---

## 7. Manual Load Test Commands

### Sequential Test with curl
```bash
# Simple sequential load test (100 requests)
for i in {1..100}; do
  curl -s -o /dev/null -w "%{time_total}\n" \
    http://localhost:8000/api/v1/public/posts
done | awk '{sum+=$1; count++} END {print "Average:", sum/count "s"}'
```

### Parallel Test with Background Jobs
```bash
# Parallel requests (use with caution)
for i in {1..10}; do
  (
    for j in {1..10}; do
      curl -s -o /dev/null -w "%{http_code}\n" \
        http://localhost:8000/api/v1/public/posts
    done
  ) &
done
wait
```

---

## 8. Performance Optimization Opportunities

### Current Configuration
```php
// Next.js Cache Configuration (frontend)
const CMS_REVALIDATE_SECONDS = 60;

// This provides:
// - ISR (Incremental Static Regeneration)
// - 60-second stale-while-revalidate
```

### Recommendations

| Area | Current | Recommended |
|------|---------|-------------|
| Database Indexing | Unknown | Add indexes on `posts.slug`, `posts.category` |
| Query Optimization | Unknown | Review N+1 queries in `PostController` |
| Caching Layer | File/DB | Consider Redis for high traffic |
| CDN | None | Add for static assets |
| Connection Pool | Default | Tune for concurrent load |

---

## 9. Full Test Suite Commands

### When Server is Available, Run:

```bash
#!/bin/bash
# load-test-suite.sh

BASE_URL="http://localhost:8000/api/v1/public"
CONCURRENT=10
REQUESTS=100

echo "=== Web CMS Load Test Suite ==="
echo "Date: $(date)"
echo ""

# Test 1: Navigation endpoint (lightweight)
echo "--- Test 1: Navigation ---"
ab -n $REQUESTS -c $CONCURRENT "$BASE_URL/navigation"

# Test 2: Posts list (medium)
echo "--- Test 2: Posts List ---"
ab -n $REQUESTS -c $CONCURRENT "$BASE_URL/posts"

# Test 3: Homepage (complex)
echo "--- Test 3: Homepage ---"
ab -n $REQUESTS -c $CONCURRENT "$BASE_URL/homepage"

# Test 4: Search (heavy)
echo "--- Test 4: Search ---"
ab -n $REQUESTS -c $CONCURRENT "$BASE_URL/search?q=test"

# Test 5: Case Statistics (data-heavy)
echo "--- Test 5: Case Statistics ---"
ab -n $REQUESTS -c $CONCURRENT "$BASE_URL/case-statistics"

echo "=== Load Test Complete ==="
```

---

## 10. Summary

| Aspect | Status |
|--------|--------|
| Test Executed | ❌ No (server offline) |
| Apache Bench Available | ✅ Yes |
| Alternative Methods | ✅ Documented |
| Test Plan Ready | ✅ Yes |

### Next Steps
1. Start backend server: `cd backend && php artisan serve`
2. Verify database connection: `cd backend && php artisan migrate:status`
3. Run full load test suite
4. Compare results against target metrics
5. Optimize based on findings

### Notes
- Backend must be running for valid load tests
- Database should be seeded with realistic data
- Tests should run on production-like environment for accurate results
- Consider using staging environment for load testing
