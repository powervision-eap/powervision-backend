import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || 'test-token';

export const options = {
  stages: [
    { duration: '30s', target: 100 }, // ramp up from 0 to 100 users over 30s
    { duration: '2m', target: 100 },  // sustain 100 users for 2 minutes
    { duration: '30s', target: 0 },   // ramp down from 100 to 0 users
  ],
  thresholds: {
    'http_req_duration': ['p(95)<2000', 'p(99)<3000'], // 95% under 2s, 99% under 3s
    'http_req_failed': ['rate<0.01'], // error rate must be less than 1%
    'http_requests': ['count>100'], // must have at least 100 requests
  },
  ext: {
    loadimpact: {
      projectID: 3486325,
      name: 'PowerVision Dashboard Load Test',
    },
  },
};

export default function () {
  const params = {
    headers: {
      'Authorization': `Bearer ${AUTH_TOKEN}`,
      'Content-Type': 'application/json',
    },
  };

  // Test main dashboard endpoint
  let response = http.get(`${BASE_URL}/api/reports/dashboard`, params);
  check(response, {
    'dashboard status is 200': (r) => r.status === 200,
    'dashboard response time < 2s': (r) => r.timings.duration < 2000,
    'dashboard has data': (r) => r.body && r.body.length > 0,
  });

  // Small delay between requests
  sleep(1);

  // Test utilization endpoint
  response = http.get(`${BASE_URL}/api/reports/utilization`, params);
  check(response, {
    'utilization status is 200': (r) => r.status === 200,
    'utilization response time < 2s': (r) => r.timings.duration < 2000,
  });

  sleep(1);

  // Test engagement metrics
  response = http.get(`${BASE_URL}/api/reports/engagement`, params);
  check(response, {
    'engagement status is 200': (r) => r.status === 200,
    'engagement response time < 2s': (r) => r.timings.duration < 2000,
  });

  sleep(2);
}
