import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || 'test-token';

export const options = {
  stages: [
    { duration: '30s', target: 30 },  // ramp up to 30 users (reports are expensive)
    { duration: '2m', target: 30 },   // sustain for 2 minutes
    { duration: '30s', target: 0 },   // ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<5000', 'p(99)<8000'], // 95% under 5s (reports take longer)
    'http_req_failed': ['rate<0.05'], // error rate < 5% (reports may timeout)
    'http_requests': ['count>50'],
  },
};

export default function () {
  const params = {
    headers: {
      'Authorization': `Bearer ${AUTH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    timeout: '30s',
  };

  // Test 1: Get dashboard (light load)
  let response = http.get(`${BASE_URL}/api/reports/dashboard`, params);
  check(response, {
    'dashboard status is 200': (r) => r.status === 200,
    'dashboard response time < 3s': (r) => r.timings.duration < 3000,
  });

  sleep(2);

  // Test 2: Get detailed utilization (heavier load)
  response = http.get(`${BASE_URL}/api/reports/utilization/detailed`, params);
  check(response, {
    'detailed-utilization status is 200': (r) => r.status === 200,
    'detailed-utilization response time < 5s': (r) => r.timings.duration < 5000,
  });

  sleep(2);

  // Test 3: Get engagement metrics
  response = http.get(`${BASE_URL}/api/reports/engagement`, params);
  check(response, {
    'engagement status is 200': (r) => r.status === 200,
    'engagement response time < 4s': (r) => r.timings.duration < 4000,
  });

  sleep(2);

  // Test 4: Queue export (async operation)
  const exportPayload = JSON.stringify({
    type: 'employees',
    format: 'csv',
  });

  response = http.post(`${BASE_URL}/api/export/queue`, exportPayload, params);
  check(response, {
    'export-queue status is 200 or 202': (r) => r.status === 200 || r.status === 202,
    'export-queue response time < 3s': (r) => r.timings.duration < 3000,
  });

  sleep(3);

  // Test 5: Get account listing report
  response = http.get(`${BASE_URL}/api/reports/accounts/listing`, params);
  check(response, {
    'accounts-listing status is 200': (r) => r.status === 200,
    'accounts-listing response time < 5s': (r) => r.timings.duration < 5000,
  });

  sleep(3);
}
