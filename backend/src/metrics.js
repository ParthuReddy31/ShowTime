import client from 'prom-client';

export function createMetrics() {
  const registry = new client.Registry();
  registry.setDefaultLabels({ app: 'showtime-api' });
  client.collectDefaultMetrics({ register: registry });

  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request latency',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
    registers: [registry],
  });

  const tmdbCache = new client.Counter({
    name: 'showtime_tmdb_cache_total',
    help: 'TMDB proxy cache lookups',
    labelNames: ['result'],
    registers: [registry],
  });

  const tmdbUpstream = new client.Histogram({
    name: 'showtime_tmdb_upstream_duration_seconds',
    help: 'Latency of calls to the TMDB API',
    labelNames: ['status'],
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5],
    registers: [registry],
  });

  const businessEvents = new client.Counter({
    name: 'showtime_events_total',
    help: 'Product events (signups, logins, plays, list adds, ratings)',
    labelNames: ['event'],
    registers: [registry],
  });

  function httpMiddleware(req, res, next) {
    const end = httpDuration.startTimer();
    res.on('finish', () => {
      // Use the matched route template, not the raw URL, to keep label cardinality bounded.
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      end({ method: req.method, route, status: res.statusCode });
    });
    next();
  }

  return { registry, httpMiddleware, tmdbCache, tmdbUpstream, businessEvents };
}
