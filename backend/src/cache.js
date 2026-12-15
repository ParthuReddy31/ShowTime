import Redis from 'ioredis';

// Falls back to a bounded in-process cache so local dev works without Redis.
export function createMemoryCache(maxEntries = 500) {
  const store = new Map();
  return {
    kind: 'memory',
    async get(key) {
      const hit = store.get(key);
      if (!hit) return null;
      if (hit.expires < Date.now()) {
        store.delete(key);
        return null;
      }
      return hit.value;
    },
    async set(key, value, ttlSeconds) {
      if (store.size >= maxEntries) store.delete(store.keys().next().value);
      store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
    },
    async ping() {},
    async close() {},
  };
}

export function createRedisCache(url, logger) {
  const client = new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: false });
  client.on('error', (err) => logger.warn({ err: err.message }, 'redis error'));

  return {
    kind: 'redis',
    async get(key) {
      try {
        return await client.get(key);
      } catch {
        return null; // cache outage must not take the API down
      }
    },
    async set(key, value, ttlSeconds) {
      try {
        await client.set(key, value, 'EX', ttlSeconds);
      } catch {
        /* best effort */
      }
    },
    async ping() {
      await client.ping();
    },
    async close() {
      await client.quit();
    },
  };
}

export function createCache(url, logger) {
  return url ? createRedisCache(url, logger) : createMemoryCache();
}
