# Load Testing Guide

This document explains how to run load tests for PowerVision using k6.

## Table of Contents

- [Installation](#installation)
- [Running Load Tests](#running-load-tests)
- [Test Suites](#test-suites)
- [Baseline Metrics](#baseline-metrics)
- [Interpreting Results](#interpreting-results)
- [Advanced Usage](#advanced-usage)

## Installation

### Prerequisites

- Node.js 24.11.1+ (check with `node --version`)
- npm 10.x+ (check with `npm --version`)
- PowerVision backend running locally or remotely

### Install k6

#### Option 1: macOS (Homebrew)

```bash
brew install k6
```

#### Option 2: Linux (Ubuntu/Debian)

```bash
sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

#### Option 3: Windows

```powershell
choco install k6
```

Or download from: https://github.com/grafana/k6/releases

#### Option 4: Docker

```bash
docker pull grafana/k6:latest
```

### Verify Installation

```bash
k6 version
# Should output: k6 v0.50.0 or higher
```

## Running Load Tests

### Prerequisites

Ensure the PowerVision backend is running:

```bash
npm run start:dev
```

The default BASE_URL is `http://localhost:3000`.

### Run Individual Load Tests

#### Dashboard Load Test

```bash
npm run load-test:dashboard
```

Tests the dashboard and reporting endpoints with 100 concurrent users.

**Metrics:**
- 95% response time < 2s
- Error rate < 1%

#### Booking Load Test

```bash
npm run load-test:booking
```

Tests the booking flow (search → create → reschedule) with 50 concurrent users.

**Metrics:**
- 95% response time < 1.5s
- Error rate < 2%

#### Reports Load Test

```bash
npm run load-test:reports
```

Tests report generation endpoints (dashboard, utilization, engagement, export) with 30 concurrent users.

**Metrics:**
- 95% response time < 5s
- Error rate < 5% (reports may timeout)

#### Auth Load Test

```bash
npm run load-test:auth
```

Tests authentication endpoints (login, register, refresh, OTP) with 100 concurrent users.

**Metrics:**
- 95% response time < 1s
- Error rate < 1%

### Run All Load Tests

```bash
npm run load-test:all
```

Runs dashboard → booking → reports → auth sequentially.

## Test Suites

### 1. Dashboard Load Test (`dashboard-load.js`)

**Purpose:** Measure performance of analytics and reporting endpoints under load.

**Load Profile:**
- Ramp up: 0 → 100 users over 30 seconds
- Sustain: 100 users for 2 minutes
- Ramp down: 100 → 0 over 30 seconds
- Total duration: ~3 minutes

**Endpoints Tested:**
- `GET /api/reports/dashboard` — Main dashboard
- `GET /api/reports/utilization` — Service utilization metrics
- `GET /api/reports/engagement` — Engagement metrics

**Baseline Metrics:**
- p95 response time: < 2000ms
- p99 response time: < 3000ms
- Error rate: < 1%
- Minimum requests: 100

### 2. Booking Load Test (`booking-load.js`)

**Purpose:** Test the complete booking workflow under concurrent user load.

**Load Profile:**
- Ramp up: 0 → 50 users over 20 seconds
- Sustain: 50 users for 2 minutes
- Ramp down: 50 → 0 over 20 seconds
- Total duration: ~2.5 minutes

**Workflow:**
1. Get available slots
2. Create booking
3. View my bookings
4. Reschedule booking (if created)

**Endpoints Tested:**
- `GET /api/mobile/booking/available-slots` — List available appointment slots
- `POST /api/mobile/booking` — Create new booking
- `GET /api/mobile/booking/my-bookings` — View user's bookings
- `PATCH /api/mobile/booking/:id/reschedule` — Reschedule booking

**Baseline Metrics:**
- p95 response time: < 1500ms
- p99 response time: < 2500ms
- Error rate: < 2%
- Minimum requests: 80

### 3. Reports Load Test (`reports-load.js`)

**Purpose:** Test heavy report generation operations and query performance.

**Load Profile:**
- Ramp up: 0 → 30 users over 30 seconds (lighter load for expensive operations)
- Sustain: 30 users for 2 minutes
- Ramp down: 30 → 0 over 30 seconds
- Total duration: ~3 minutes

**Endpoints Tested:**
- `GET /api/reports/dashboard` — Main dashboard
- `GET /api/reports/utilization/detailed` — Detailed utilization report
- `GET /api/reports/engagement` — Engagement metrics
- `POST /api/export/queue` — Queue async export
- `GET /api/reports/accounts/listing` — Account listing report

**Baseline Metrics:**
- p95 response time: < 5000ms (higher due to complexity)
- p99 response time: < 8000ms
- Error rate: < 5% (allows for timeouts on heavy operations)
- Minimum requests: 50

### 4. Auth Load Test (`auth-load.js`)

**Purpose:** Measure authentication and authorization throughput under load.

**Load Profile:**
- Ramp up: 0 → 100 users over 30 seconds
- Sustain: 100 users for 2 minutes
- Ramp down: 100 → 0 over 30 seconds
- Total duration: ~3 minutes

**Workflow:**
- 50% of users: CMS login → refresh token
- 50% of users: Mobile login → verify OTP

**Endpoints Tested:**
- `POST /api/auth/login` — CMS staff login
- `POST /api/auth/refresh` — Refresh access token
- `POST /api/mobile/auth/login` — Mobile employee login
- `POST /api/mobile/auth/verify-otp` — Verify OTP

**Baseline Metrics:**
- p95 response time: < 1000ms
- p99 response time: < 2000ms
- Error rate: < 1%
- Minimum requests: 200

## Baseline Metrics

These baseline metrics are established with the current PowerVision backend code. They represent acceptable performance thresholds for:
- Local development environment
- Single instance deployment
- No external load balancing
- Standard hardware (8GB+ RAM, modern CPU)

### Dashboard Test Baseline

```
✓ http_req_duration.............p(95)<2000
✓ http_req_failed..............rate<0.01
✓ http_requests...............count>100
```

Expected results:
- ~100-150 total requests
- p95 response time: 500-1500ms
- Error rate: 0-0.5%

### Booking Test Baseline

```
✓ http_req_duration.............p(95)<1500
✓ http_req_failed..............rate<0.02
✓ http_requests...............count>80
```

Expected results:
- ~80-120 total requests
- p95 response time: 400-1200ms
- Error rate: 0-1%

### Reports Test Baseline

```
✓ http_req_duration.............p(95)<5000
✓ http_req_failed..............rate<0.05
✓ http_requests...............count>50
```

Expected results:
- ~50-80 total requests
- p95 response time: 1000-4000ms
- Error rate: 0-2%

### Auth Test Baseline

```
✓ http_req_duration.............p(95)<1000
✓ http_req_failed..............rate<0.01
✓ http_requests...............count>200
```

Expected results:
- ~200-300 total requests
- p95 response time: 200-800ms
- Error rate: 0-0.5%

## Interpreting Results

### Success Indicators

A load test **passes** when:

1. ✅ All thresholds met (shown as `✓` in output)
2. ✅ Error rate below acceptable threshold
3. ✅ No hanging requests or timeouts
4. ✅ Consistent response times (no sudden spikes)

Example of a passing test:

```
✓ dashboard status is 200
✓ dashboard response time < 2s
✓ dashboard has data
✓ http_req_duration...........p(95)<2000 ✓ [P: 95%, V: 1892ms]
✓ http_req_failed............rate<0.01 ✓ [V: 0%]
✓ http_requests..............count>100 ✓ [V: 156]

run (3m0s): ✓ 0 / 156 VU
```

### Failure Indicators

A load test **fails** when:

1. ❌ Threshold not met (shown as `✗` in output)
2. ❌ Error rate exceeds limit
3. ❌ High latency (> 50% over threshold)
4. ❌ Increased error rate under load (performance degrades)

Example of a failing test:

```
✗ http_req_duration...........p(95)<2000 ✗ [P: 95%, V: 2847ms]
✗ http_req_failed............rate<0.01 ✗ [V: 3.5%]

run (3m0s): ✗ FAILED [156/156 VU]
```

### Performance Degradation Signs

Watch for these patterns:

1. **Increasing Error Rate:** Error rate increases as load increases
2. **Response Time Spikes:** Sudden jumps in p95/p99 times
3. **Connection Errors:** "Connection refused" or "Timeout" errors
4. **Database Lock:** Errors about transaction conflicts
5. **Memory Pressure:** System becomes unresponsive under sustained load

### Recommendations for Failures

If a test fails:

1. **Check Backend Health:**
   ```bash
   curl http://localhost:3000/health
   ```

2. **Monitor Resource Usage:**
   ```bash
   # On macOS/Linux
   top -p $(pgrep -f "nest start")

   # Or check database connections
   psql -c "SELECT count(*) FROM pg_stat_activity"
   ```

3. **Review Logs:**
   ```bash
   # Check NestJS logs for errors
   npm run start:dev
   ```

4. **Identify Bottlenecks:**
   - Database query performance
   - Missing indexes
   - N+1 query problems
   - Slow external API calls
   - Authentication bottlenecks

5. **Optimization Steps:**
   - Add database indexes
   - Implement caching
   - Optimize queries
   - Increase connection pool
   - Scale to multiple pods

## Advanced Usage

### Custom Environment Variables

Override default values:

```bash
# Use remote server
BASE_URL=https://api.powervision.com npm run load-test:dashboard

# Use test authentication token
AUTH_TOKEN=my-jwt-token npm run load-test:dashboard

# Combined
BASE_URL=https://staging-api.test AUTH_TOKEN=abc123 npm run load-test:dashboard
```

### Docker Execution

Run k6 in Docker:

```bash
docker run -v $(pwd)/load-tests:/scripts grafana/k6 run /scripts/dashboard-load.js
```

### Distributed Load Testing

Run the same test from multiple machines to simulate real-world distributed load:

```bash
# On machine 1
k6 run load-tests/dashboard-load.js --vus 100 --duration 2m

# On machine 2
k6 run load-tests/dashboard-load.js --vus 100 --duration 2m

# On machine 3
k6 run load-tests/dashboard-load.js --vus 100 --duration 2m
```

### Custom Load Profiles

Edit scripts to change load characteristics:

```javascript
export const options = {
  stages: [
    { duration: '1m', target: 10 },    // Warm up
    { duration: '5m', target: 50 },    // Ramp up
    { duration: '10m', target: 50 },   // Hold load
    { duration: '1m', target: 0 },     // Ramp down
  ],
};
```

### Increase Verbosity

Run with detailed output:

```bash
k6 run load-tests/dashboard-load.js -v
```

### Output to File

Generate JSON results:

```bash
k6 run load-tests/dashboard-load.js -o json=results.json
```

## Troubleshooting

### "Connection refused" Errors

- Ensure backend is running: `npm run start:dev`
- Check BASE_URL is correct
- Verify backend is listening on port 3000

### "Authentication failed" Errors

- Update test credentials in the script
- Ensure AUTH_TOKEN is valid
- Check backend auth configuration

### "Too many open files" Error

- Increase file descriptor limit: `ulimit -n 4096`
- Or reduce concurrent users: `--vus 50`

### Inconsistent Results

- Run test multiple times to identify patterns
- Check system resource usage (CPU, memory, disk)
- Ensure no other processes competing for resources
- Run during off-peak hours

### Very High Response Times

- Check network latency: `ping http://localhost:3000`
- Monitor database performance
- Check if backend is CPU/memory constrained
- Review slow query logs

## Related Documentation

- [k6 Official Docs](https://k6.io/docs/)
- [PowerVision Architecture](./docs/CODEMAPS/INDEX.md)
- [API Endpoints Reference](./docs/API/endpoints.md)
- [Development Guide](./docs/GUIDES/development.md)
