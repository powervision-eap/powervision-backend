import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
  stages: [
    { duration: '30s', target: 100 }, // ramp up to 100 users
    { duration: '2m', target: 100 },  // sustain for 2 minutes
    { duration: '30s', target: 0 },   // ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1000', 'p(99)<2000'], // auth should be fast
    'http_req_failed': ['rate<0.01'], // error rate < 1%
    'http_requests': ['count>200'],
  },
};

// Counter for unique user IDs
let userCounter = 0;

export default function () {
  const uniqueId = `${__VU}-${__ITER}`;
  const testEmail = `loadtest-${uniqueId}@powervision.test`;
  const testPassword = 'TestPassword123!@#';

  const headers = {
    'Content-Type': 'application/json',
  };

  // Scenario 1: CMS Login (50% of users)
  if (__VU % 2 === 0) {
    const loginPayload = JSON.stringify({
      email: 'admin@powervision.test',
      password: 'AdminPassword123!@#',
    });

    let response = http.post(`${BASE_URL}/api/auth/login`, loginPayload, {
      headers,
      timeout: '10s',
    });

    check(response, {
      'cms-login status is 200 or 401': (r) => r.status === 200 || r.status === 401,
      'cms-login response time < 1s': (r) => r.timings.duration < 1000,
      'cms-login has token or error': (r) => r.body && (r.body.includes('token') || r.body.includes('error')),
    });

    // Try to refresh token if login was successful
    if (response.status === 200) {
      try {
        const body = JSON.parse(response.body);
        if (body.refreshToken) {
          sleep(0.5);

          const refreshPayload = JSON.stringify({
            refreshToken: body.refreshToken,
          });

          response = http.post(`${BASE_URL}/api/auth/refresh`, refreshPayload, {
            headers,
            timeout: '10s',
          });

          check(response, {
            'refresh-token status is 200': (r) => r.status === 200,
            'refresh-token response time < 1s': (r) => r.timings.duration < 1000,
          });
        }
      } catch (e) {
        // Silent fail
      }
    }
  } else {
    // Scenario 2: Mobile Login (50% of users)
    const mobileLoginPayload = JSON.stringify({
      companyCode: 'TEST-001',
      employeeNumber: `EMP-${uniqueId}`,
      password: testPassword,
    });

    let response = http.post(
      `${BASE_URL}/api/mobile/auth/login`,
      mobileLoginPayload,
      { headers, timeout: '10s' }
    );

    check(response, {
      'mobile-login status is 200 or 401': (r) => r.status === 200 || r.status === 401,
      'mobile-login response time < 1s': (r) => r.timings.duration < 1000,
    });

    // If login requires OTP, verify it
    if (response.status === 200) {
      try {
        const body = JSON.parse(response.body);
        if (body.requiresOtp) {
          sleep(0.5);

          const otpPayload = JSON.stringify({
            otp: '000000', // Invalid OTP, but testing the endpoint
          });

          response = http.post(
            `${BASE_URL}/api/mobile/auth/verify-otp`,
            otpPayload,
            { headers, timeout: '10s' }
          );

          check(response, {
            'verify-otp status is 200 or 401': (r) => r.status === 200 || r.status === 401,
          });
        }
      } catch (e) {
        // Silent fail
      }
    }
  }

  sleep(1);
}
