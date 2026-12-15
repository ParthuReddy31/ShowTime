import pino from 'pino';
import { loadConfig } from './config.js';
import { createPool, migrate } from './db.js';
import { createRepo } from './repo.js';
import { createCache } from './cache.js';
import { createMetrics } from './metrics.js';
import { createTmdbClient } from './services/tmdb.js';
import { createApp } from './app.js';

const config = loadConfig();
const logger = pino({ level: config.logLevel, base: { service: 'showtime-api' } });

const pool = createPool(config.databaseUrl);
await migrate(pool, logger);

const cache = createCache(config.redisUrl, logger);
const metrics = createMetrics();
const repo = createRepo(pool);
const tmdb = createTmdbClient(config.tmdb, cache, metrics);

if (config.tmdb.apiKey === 'missing') logger.warn('TMDB_API_KEY is not set; catalog requests will fail');

const app = createApp({ config, repo, cache, metrics, tmdb, logger });
const server = app.listen(config.port, () => logger.info({ port: config.port, cache: cache.kind }, 'API listening'));

// Graceful shutdown so Kubernetes rolling updates don't drop in-flight requests.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  server.close(async () => {
    await Promise.allSettled([pool.end(), cache.close()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
