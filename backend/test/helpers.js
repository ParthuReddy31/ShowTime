import pino from 'pino';
import { createApp } from '../src/app.js';
import { createMemoryCache } from '../src/cache.js';
import { createMetrics } from '../src/metrics.js';
import { createTmdbClient } from '../src/services/tmdb.js';

export function fakeRepo() {
  const accounts = [];
  const refreshTokens = [];
  const profiles = [];
  const watchlist = [];
  const ratings = [];
  let seq = 1;

  return {
    async ping() {},
    async createAccount(email, passwordHash) {
      if (accounts.some((a) => a.email === email)) return null;
      const a = { id: seq++, email, password_hash: passwordHash };
      accounts.push(a);
      return a;
    },
    async findAccountByEmail(email) {
      return accounts.find((a) => a.email === email) ?? null;
    },
    async createRefreshToken({ accountId, familyId, tokenHash, expiresAt }) {
      refreshTokens.push({ id: seq++, account_id: accountId, family_id: familyId, token_hash: tokenHash, expires_at: expiresAt, used_at: null, revoked_at: null });
    },
    async findRefreshToken(tokenHash) {
      const t = refreshTokens.find((r) => r.token_hash === tokenHash);
      return t ? { ...t, email: accounts.find((a) => a.id === t.account_id)?.email } : null;
    },
    async markRefreshTokenUsed(id) {
      const t = refreshTokens.find((r) => r.id === id && !r.used_at && !r.revoked_at);
      if (t) t.used_at = new Date();
      return Boolean(t);
    },
    async revokeRefreshFamily(familyId) {
      for (const t of refreshTokens) if (t.family_id === familyId && !t.revoked_at) t.revoked_at = new Date();
    },
    _refreshTokens: refreshTokens,
    async listProfiles(accountId) {
      return profiles.filter((p) => p.account_id === accountId);
    },
    async getProfile(accountId, id) {
      return profiles.find((p) => p.account_id === accountId && p.id === id) ?? null;
    },
    async createProfile(accountId, { name, avatar, isKids, language }) {
      if (profiles.some((p) => p.account_id === accountId && p.name === name)) return null;
      const p = { id: seq++, account_id: accountId, name, avatar, is_kids: isKids, language };
      profiles.push(p);
      return p;
    },
    async deleteProfile(accountId, id) {
      const i = profiles.findIndex((p) => p.account_id === accountId && p.id === id);
      if (i >= 0) profiles.splice(i, 1);
      return i >= 0;
    },
    async listWatchlist(profileId) {
      return watchlist.filter((w) => w.profile_id === profileId);
    },
    async addToWatchlist(profileId, item) {
      watchlist.push({ profile_id: profileId, media_type: item.mediaType, media_id: item.mediaId, title: item.title });
    },
    async removeFromWatchlist() {},
    async upsertProgress() {},
    async listInProgress() {
      return [];
    },
    async clearProgress() {},
    async setRating(profileId, mediaType, mediaId, rating) {
      ratings.push({ profile_id: profileId, media_type: mediaType, media_id: mediaId, rating });
    },
    async listRatings(profileId) {
      return ratings.filter((r) => r.profile_id === profileId);
    },
    async recommendationSeeds(profileId) {
      return ratings.filter((r) => r.profile_id === profileId && r.rating === 1).map(({ media_type, media_id }) => ({ media_type, media_id }));
    },
    async dislikedKeys(profileId) {
      return new Set(ratings.filter((r) => r.profile_id === profileId && r.rating === -1).map((r) => `${r.media_type}:${r.media_id}`));
    },
  };
}

// Routes TMDB paths to canned payloads and records every upstream call.
export function fakeFetch(routes) {
  const calls = [];
  const impl = async (url) => {
    const u = new URL(url);
    calls.push(u);
    const body = routes[u.pathname.replace('/3', '')];
    if (!body) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(typeof body === 'function' ? body(u) : body), { status: 200 });
  };
  return { impl, calls };
}

export function buildApp({ tmdbRoutes = {}, config: overrides = {}, logger: customLogger } = {}) {
  const config = {
    env: 'test',
    jwtSecret: 'test-secret',
    jwtExpiresIn: '1h',
    refreshTokenDays: 14,
    cookieSecure: false,
    corsOrigins: ['http://localhost'],
    maxProfilesPerAccount: 3,
    tmdb: { apiKey: 'k', baseUrl: 'https://tmdb.test/3', cacheTtlSeconds: 60 },
    ...overrides,
  };
  const logger = customLogger ?? pino({ level: 'silent' });
  const metrics = createMetrics();
  const cache = createMemoryCache();
  const repo = fakeRepo();
  const fetcher = fakeFetch(tmdbRoutes);
  const tmdb = createTmdbClient(config.tmdb, cache, metrics, fetcher.impl);
  const app = createApp({ config, repo, cache, metrics, tmdb, logger });
  return { app, repo, fetcher };
}
