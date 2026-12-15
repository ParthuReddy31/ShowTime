// Usage: k6 run -e BASE_URL=http://localhost:8080 loadtest/k6-smoke.js
// Simulates viewers signing up, browsing rows, opening titles and saving to My List.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 20 },
    { duration: '15s', target: 0 },
  ],
  // The run fails if the platform misses these SLOs; usable as a CI gate.
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

export function setup() {
  const email = `load-${Date.now()}@example.com`;
  const res = http.post(`${BASE}/api/auth/register`, JSON.stringify({ email, password: 'load-test-pass' }), {
    headers: { 'Content-Type': 'application/json' },
  });
  const token = res.json('token');
  const profiles = http.get(`${BASE}/api/profiles`, { headers: { Authorization: `Bearer ${token}` } });
  return { token, profileId: profiles.json('0.id') };
}

export default function ({ token, profileId }) {
  const headers = { Authorization: `Bearer ${token}`, 'X-Profile-Id': String(profileId), 'Content-Type': 'application/json' };

  const trending = http.get(`${BASE}/api/catalog/movie/trending`, { headers });
  check(trending, { 'trending 200': (r) => r.status === 200 });

  http.get(`${BASE}/api/catalog/movie/category/popular`, { headers });
  http.get(`${BASE}/api/profiles/${profileId}/recommendations`, { headers });

  const first = trending.status === 200 ? trending.json('results.0') : null;
  if (first) {
    const detail = http.get(`${BASE}/api/catalog/movie/${first.id}`, { headers });
    check(detail, { 'detail 200': (r) => r.status === 200 });
    http.post(
      `${BASE}/api/profiles/${profileId}/watchlist`,
      JSON.stringify({ mediaType: 'movie', mediaId: first.id, title: first.title, posterPath: first.poster_path }),
      { headers },
    );
  }
  sleep(1);
}
