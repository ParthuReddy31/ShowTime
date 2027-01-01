function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function flag(name) {
  const value = process.env[name];
  if (value === undefined || value === '') return undefined;
  return ['1', 'true', 'yes'].includes(value.toLowerCase());
}

export function loadConfig() {
  const env = process.env.NODE_ENV ?? 'development';
  const isProd = env === 'production';
  const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:8080')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    env,
    port: Number(process.env.PORT ?? 4000),
    // Number of proxies in front of the API (ingress = 1; nginx + ALB on EC2 = 2). Used for client IPs in rate limiting.
    trustProxy: Number(process.env.TRUST_PROXY ?? 1),
    logLevel: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
    // Refuse to boot in production with the dev placeholder secret.
    jwtSecret: isProd ? required('JWT_SECRET') : (process.env.JWT_SECRET ?? 'dev-only-insecure-secret'),
    // Access tokens live in browser memory only, so keep them short; the refresh cookie renews them.
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '15m',
    refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS ?? 14),
    // Secure cookies are only sent over HTTPS. Default: on when the site itself is served over HTTPS
    // (every CORS origin is https://), off for plain-HTTP local runs like http://localhost:8081.
    cookieSecure: flag('COOKIE_SECURE') ?? (corsOrigins.length > 0 && corsOrigins.every((o) => o.startsWith('https://'))),
    databaseUrl: required('DATABASE_URL', isProd ? undefined : 'postgres://showtime:showtime@localhost:5432/showtime'),
    redisUrl: process.env.REDIS_URL ?? '',
    tmdb: {
      apiKey: required('TMDB_API_KEY', isProd ? undefined : 'missing'),
      baseUrl: process.env.TMDB_BASE_URL ?? 'https://api.themoviedb.org/3',
      cacheTtlSeconds: Number(process.env.TMDB_CACHE_TTL ?? 900),
    },
    corsOrigins,
    maxProfilesPerAccount: Number(process.env.MAX_PROFILES ?? 5),
  };
}
