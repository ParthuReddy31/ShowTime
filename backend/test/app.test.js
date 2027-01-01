import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './helpers.js';

async function signup(app, email = 'viewer@example.com') {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'correct-horse' });
  assert.equal(res.status, 201);
  const profiles = await request(app).get('/api/profiles').set('Authorization', `Bearer ${res.body.token}`);
  return { token: res.body.token, profileId: profiles.body[0].id };
}

describe('platform endpoints', () => {
  it('serves liveness, readiness and prometheus metrics', async () => {
    const { app } = buildApp();
    assert.equal((await request(app).get('/healthz')).status, 200);
    const ready = await request(app).get('/readyz');
    assert.equal(ready.body.checks.database, 'ok');
    const metrics = await request(app).get('/metrics');
    assert.match(metrics.text, /http_request_duration_seconds/);
  });

  it('sets security headers and hides the framework', async () => {
    const { app } = buildApp();
    const res = await request(app).get('/healthz');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.ok(res.headers['content-security-policy']);
  });
});

describe('auth', () => {
  it('registers, rejects duplicates, and logs in', async () => {
    const { app } = buildApp();
    await signup(app);
    const dup = await request(app).post('/api/auth/register').send({ email: 'VIEWER@example.com', password: 'correct-horse' });
    assert.equal(dup.status, 409, 'emails are case-insensitive');

    const bad = await request(app).post('/api/auth/login').send({ email: 'viewer@example.com', password: 'wrong-pass' });
    assert.equal(bad.status, 401);
    const good = await request(app).post('/api/auth/login').send({ email: 'viewer@example.com', password: 'correct-horse' });
    assert.ok(good.body.token);
  });

  it('validates input', async () => {
    const { app } = buildApp();
    const res = await request(app).post('/api/auth/register').send({ email: 'nope', password: 'short' });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /email/);
  });

  it('protects private routes', async () => {
    const { app } = buildApp();
    assert.equal((await request(app).get('/api/profiles')).status, 401);
    assert.equal((await request(app).get('/api/catalog/movie/genres')).status, 401);
    const forged = await request(app).get('/api/profiles').set('Authorization', 'Bearer not-a-jwt');
    assert.equal(forged.status, 401);
  });
});

describe('profiles', () => {
  it('enforces profile limits and ownership', async () => {
    const { app } = buildApp();
    const a = await signup(app, 'a@example.com');
    const b = await signup(app, 'b@example.com');
    const auth = { Authorization: `Bearer ${a.token}` };

    assert.equal((await request(app).post('/api/profiles').set(auth).send({ name: 'Kid', isKids: true })).status, 201);
    assert.equal((await request(app).post('/api/profiles').set(auth).send({ name: 'Kid' })).status, 409);
    assert.equal((await request(app).post('/api/profiles').set(auth).send({ name: 'Third' })).status, 201);
    assert.equal((await request(app).post('/api/profiles').set(auth).send({ name: 'Fourth' })).status, 422);

    // Account A cannot read account B's list.
    const foreign = await request(app).get(`/api/profiles/${b.profileId}/watchlist`).set(auth);
    assert.equal(foreign.status, 404);
  });

  it('adds titles to My List', async () => {
    const { app } = buildApp();
    const { token, profileId } = await signup(app);
    const auth = { Authorization: `Bearer ${token}` };
    const add = await request(app)
      .post(`/api/profiles/${profileId}/watchlist`)
      .set(auth)
      .send({ mediaType: 'movie', mediaId: 550, title: 'Some Film', posterPath: '/p.jpg' });
    assert.equal(add.status, 204);
    const list = await request(app).get(`/api/profiles/${profileId}/watchlist`).set(auth);
    assert.equal(list.body[0].media_id, 550);
  });

  it('rejects path traversal in image paths', async () => {
    const { app } = buildApp();
    const { token, profileId } = await signup(app);
    const res = await request(app)
      .post(`/api/profiles/${profileId}/watchlist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ mediaType: 'movie', mediaId: 1, title: 'x', posterPath: '/../../etc/passwd' });
    assert.equal(res.status, 400);
  });
});

describe('catalog proxy', () => {
  const tmdbRoutes = {
    '/genre/movie/list': { genres: [{ id: 28, name: 'Action' }] },
    '/search/multi': {
      results: [
        { id: 1, media_type: 'movie', title: 'Cartoon', genre_ids: [16] },
        { id: 2, media_type: 'movie', title: 'Thriller', genre_ids: [53] },
        { id: 3, media_type: 'person', name: 'Someone' },
      ],
    },
    '/movie/10/recommendations': { results: [{ id: 11, title: 'A' }, { id: 12, title: 'B' }] },
  };

  it('serves login-page posters without auth, dropping adult and malformed paths', async () => {
    const { app } = buildApp({
      tmdbRoutes: {
        '/trending/movie/week': { results: [{ id: 1, poster_path: '/a.jpg' }, { id: 2, poster_path: '/b.jpg', adult: true }, { id: 3, poster_path: '/../x' }] },
        '/trending/tv/week': { results: [{ id: 4, poster_path: '/a.jpg' }, { id: 5, poster_path: null }] },
      },
    });
    const res = await request(app).get('/api/public/posters');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { posters: ['/a.jpg'] });
  });

  it('never leaks the TMDB key and caches responses', async () => {
    const { app, fetcher } = buildApp({ tmdbRoutes });
    const { token } = await signup(app);
    const auth = { Authorization: `Bearer ${token}` };

    const first = await request(app).get('/api/catalog/movie/genres').set(auth);
    await request(app).get('/api/catalog/movie/genres').set(auth);
    assert.deepEqual(first.body.genres[0], { id: 28, name: 'Action' });
    assert.equal(fetcher.calls.length, 1, 'second request is served from cache');
    assert.doesNotMatch(JSON.stringify(first.body), /api_key/);
  });

  it('filters search for kids profiles and drops people', async () => {
    const { app } = buildApp({ tmdbRoutes });
    const { token } = await signup(app);
    const auth = { Authorization: `Bearer ${token}` };
    const kid = await request(app).post('/api/profiles').set(auth).send({ name: 'Kid', isKids: true });

    const adult = await request(app).get('/api/catalog/search?q=x').set(auth);
    assert.equal(adult.body.results.length, 2);
    const kids = await request(app).get('/api/catalog/search?q=x').set(auth).set('X-Profile-Id', String(kid.body.id));
    assert.deepEqual(kids.body.results.map((r) => r.title), ['Cartoon']);
  });

  it('rejects someone else\'s profile id in the header', async () => {
    const { app } = buildApp({ tmdbRoutes });
    const a = await signup(app, 'a@example.com');
    const b = await signup(app, 'b@example.com');
    const res = await request(app)
      .get('/api/catalog/movie/genres')
      .set('Authorization', `Bearer ${a.token}`)
      .set('X-Profile-Id', String(b.profileId));
    assert.equal(res.status, 403);
  });

  it('rejects unknown categories instead of proxying arbitrary paths', async () => {
    const { app, fetcher } = buildApp({ tmdbRoutes });
    const { token } = await signup(app);
    const res = await request(app).get('/api/catalog/movie/category/..%2F..%2Faccount').set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 400);
    assert.equal(fetcher.calls.length, 0);
  });

  it('builds recommendations from likes and excludes the seed', async () => {
    const { app } = buildApp({ tmdbRoutes });
    const { token, profileId } = await signup(app);
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).put(`/api/profiles/${profileId}/ratings`).set(auth).send({ mediaType: 'movie', mediaId: 10, rating: 1 });
    await request(app).put(`/api/profiles/${profileId}/ratings`).set(auth).send({ mediaType: 'movie', mediaId: 12, rating: -1 });

    const res = await request(app).get(`/api/profiles/${profileId}/recommendations`).set(auth);
    assert.equal(res.body.personalised, true);
    assert.deepEqual(res.body.results.map((r) => r.id), [11], 'disliked title 12 is filtered out');
  });
});

describe('refresh-token sessions', () => {
  const creds = { email: 'viewer@example.com', password: 'correct-horse' };
  const refreshCookie = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('sv_refresh='));
  const cookiePair = (setCookie) => setCookie.split(';')[0];

  it('sets an httpOnly, SameSite=Strict cookie scoped to /api/auth on signup and login', async () => {
    const { app } = buildApp();
    const signup = await request(app).post('/api/auth/register').send(creds);
    const cookie = refreshCookie(signup);
    assert.ok(cookie, 'signup sets the refresh cookie');
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Path=\/api\/auth/);
    assert.doesNotMatch(cookie, /Secure/, 'plain-HTTP config leaves Secure off');
    assert.ok(signup.body.token, 'the access token is still returned in the body');

    const login = await request(app).post('/api/auth/login').send(creds);
    assert.ok(refreshCookie(login));
  });

  it('marks the cookie Secure when the site is served over HTTPS', async () => {
    const { app } = buildApp({ config: { cookieSecure: true } });
    const res = await request(app).post('/api/auth/register').send(creds);
    assert.match(refreshCookie(res), /Secure/);
  });

  it('issues a new access token from the cookie and rotates the cookie', async () => {
    const { app } = buildApp();
    const login = await request(app).post('/api/auth/register').send(creds);
    const first = cookiePair(refreshCookie(login));

    const res = await request(app).post('/api/auth/refresh').set('Cookie', first);
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.account.email, creds.email);
    const second = cookiePair(refreshCookie(res));
    assert.notEqual(second, first, 'every refresh replaces the cookie');

    const profiles = await request(app).get('/api/profiles').set('Authorization', `Bearer ${res.body.token}`);
    assert.equal(profiles.status, 200, 'the refreshed access token works');
  });

  it('rejects refresh without a cookie or with a made-up one', async () => {
    const { app } = buildApp();
    assert.equal((await request(app).post('/api/auth/refresh')).status, 401);
    const fake = await request(app).post('/api/auth/refresh').set('Cookie', 'sv_refresh=not-a-real-token');
    assert.equal(fake.status, 401);
    assert.match(refreshCookie(fake), /Expires=Thu, 01 Jan 1970/, 'a bad cookie is cleared');
  });

  it('lets two tabs refresh with the same cookie at the same moment', async () => {
    const { app } = buildApp();
    const login = await request(app).post('/api/auth/register').send(creds);
    const cookie = cookiePair(refreshCookie(login));
    const [a, b] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', cookie),
      request(app).post('/api/auth/refresh').set('Cookie', cookie),
    ]);
    assert.deepEqual([a.status, b.status], [200, 200]);
  });

  it('revokes the whole login when an old refresh token is replayed', async () => {
    const { app, repo } = buildApp();
    const login = await request(app).post('/api/auth/register').send(creds);
    const stolen = cookiePair(refreshCookie(login));
    const rotated = await request(app).post('/api/auth/refresh').set('Cookie', stolen);
    const current = cookiePair(refreshCookie(rotated));

    // Age the used token past the two-tab grace window, then replay it.
    for (const t of repo._refreshTokens) if (t.used_at) t.used_at = new Date(Date.now() - 60_000);
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', stolen);
    assert.equal(replay.status, 401);

    const legit = await request(app).post('/api/auth/refresh').set('Cookie', current);
    assert.equal(legit.status, 401, 'the real user is signed out too, so the thief’s copy is worthless');
  });

  it('logs out by revoking the refresh token and clearing the cookie', async () => {
    const { app } = buildApp();
    const login = await request(app).post('/api/auth/register').send(creds);
    const cookie = cookiePair(refreshCookie(login));

    const out = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    assert.equal(out.status, 204);
    assert.match(refreshCookie(out), /Expires=Thu, 01 Jan 1970/);
    assert.equal((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status, 401);
    assert.equal((await request(app).post('/api/auth/logout')).status, 204, 'logout without a cookie is harmless');
  });
});

describe('cookie security defaults', () => {
  it('turns Secure on only when every site origin is HTTPS', async () => {
    const { loadConfig } = await import('../src/config.js');
    const saved = { CORS_ORIGINS: process.env.CORS_ORIGINS, COOKIE_SECURE: process.env.COOKIE_SECURE };
    try {
      delete process.env.COOKIE_SECURE;
      process.env.CORS_ORIGINS = 'https://a.example,https://b.example';
      assert.equal(loadConfig().cookieSecure, true);
      process.env.CORS_ORIGINS = 'http://localhost:8081';
      assert.equal(loadConfig().cookieSecure, false);
      process.env.COOKIE_SECURE = 'true';
      assert.equal(loadConfig().cookieSecure, true, 'COOKIE_SECURE overrides the default');
      assert.equal(loadConfig().jwtExpiresIn, process.env.JWT_EXPIRES_IN ?? '15m');
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
});

describe('logging', () => {
  it('never writes tokens or cookies to the request log', async () => {
    const { default: pino } = await import('pino');
    const lines = [];
    const logger = pino({ level: 'info' }, { write: (line) => lines.push(line) });
    const { app } = buildApp({ logger });
    const res = await request(app).post('/api/auth/register').send({ email: 'log@example.com', password: 'correct-horse' });
    const cookie = res.headers['set-cookie'][0].split(';')[0].split('=')[1];
    await request(app).post('/api/auth/refresh').set('Cookie', `sv_refresh=${cookie}`);

    const log = lines.join('\n');
    assert.ok(log.includes('/api/auth/refresh'), 'requests are logged');
    assert.ok(!log.includes(cookie), 'the refresh token is redacted');
    assert.ok(!log.includes(res.body.token), 'the access token is not logged');
  });
});
