import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || 'test-token';

export const options = {
  stages: [
    { duration: '20s', target: 50 },  // ramp up from 0 to 50 users over 20s
    { duration: '2m', target: 50 },   // sustain 50 users for 2 minutes
    { duration: '20s', target: 0 },   // ramp down from 50 to 0 users
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1500', 'p(99)<2500'], // 95% under 1.5s
    'http_req_failed': ['rate<0.02'], // error rate must be less than 2%
    'http_requests': ['count>80'],
  },
};

export default function () {
  const params = {
    headers: {
      'Authorization': `Bearer ${AUTH_TOKEN}`,
      'Content-Type': 'application/json',
    },
  };

  // Step 1: Get available slots
  let response = http.get(`${BASE_URL}/api/mobile/booking/available-slots`, params);
  check(response, {
    'available-slots status is 200': (r) => r.status === 200,
    'available-slots response time < 1.5s': (r) => r.timings.duration < 1500,
  });

  sleep(1);

  // Step 2: Create booking
  const bookingPayload = JSON.stringify({
    providerId: '550e8400-e29b-41d4-a716-446655440000',
    scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    sessionType: 'INDIVIDUAL',
  });

  response = http.post(`${BASE_URL}/api/mobile/booking`, bookingPayload, params);
  check(response, {
    'create booking status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    'create booking response time < 1500ms': (r) => r.timings.duration < 1500,
  });

  let bookingId = null;
  if (response.status === 200 || response.status === 201) {
    try {
      const body = JSON.parse(response.body);
      bookingId = body.id;
    } catch (e) {
      // Silent fail, bookingId remains null
    }
  }

  sleep(1);

  // Step 3: View my bookings
  response = http.get(`${BASE_URL}/api/mobile/booking/my-bookings`, params);
  check(response, {
    'my-bookings status is 200': (r) => r.status === 200,
    'my-bookings has array': (r) => r.body && Array.isArray(JSON.parse(r.body || '[]')),
  });

  // Step 4: Reschedule if we have a booking ID (optional)
  if (bookingId) {
    const reschedulePayload = JSON.stringify({
      scheduledAt: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(),
    });

    response = http.patch(
      `${BASE_URL}/api/mobile/booking/${bookingId}/reschedule`,
      reschedulePayload,
      params
    );
    check(response, {
      'reschedule status is 200': (r) => r.status === 200,
      'reschedule response time < 1500ms': (r) => r.timings.duration < 1500,
    });

    sleep(1);
  }

  sleep(2);
}
