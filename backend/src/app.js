import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { requireAuth, profileContext } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter, publicRouter } from './routes/catalog.js';
import { profilesRouter } from './routes/profiles.js';

export function createApp(deps) {
  const { config, repo, cache, metrics, logger } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ?? 1); // proxies in front of us; needed for correct client IPs in rate limiting
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: false }));
  app.use(express.json({ limit: '16kb' }));
  app.use(metrics.httpMiddleware);
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => ['/healthz', '/readyz', '/metrics'].includes(req.url) },
      // Tokens never reach the logs: the access token header, the refresh cookie, and the cookie we set.
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    }),
  );

  // Probes and metrics are mounted before the global rate limiter so scraping is never throttled.
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    const checks = {};
    try {
      await repo.ping();
      checks.database = 'ok';
    } catch (err) {
      checks.database = err.message;
    }
    try {
      await cache.ping();
      checks.cache = 'ok';
    } catch (err) {
      checks.cache = err.message;
    }
    // Cache is optional, the database is not.
    res.status(checks.database === 'ok' ? 200 : 503).json({ status: checks.database === 'ok' ? 'ready' : 'degraded', checks });
  });
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', metrics.registry.contentType);
    res.send(await metrics.registry.metrics());
  });

  const api = express.Router();
  api.use(rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
  api.use('/auth', authRouter(deps));
  api.use('/public', publicRouter(deps));
  api.use('/catalog', requireAuth(config), profileContext(repo), catalogRouter(deps));
  api.use('/profiles', requireAuth(config), profilesRouter(deps));
  app.use('/api', api);

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

  app.use((err, req, res, _next) => {
    const status = err.status ?? err.statusCode ?? 500;
    if (status >= 500) req.log?.error({ err }, 'request failed');
    res.status(status).json({ error: status >= 500 && status !== 502 ? 'Internal server error' : err.message });
  });

  return app;
}
