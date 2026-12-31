function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig() {
  const env = process.env.NODE_ENV ?? 'development';
  const isProd = env === 'production';

  return {
    env,
    port: Number(process.env.PORT ?? 4000),
    // Number of proxies in front of the API (ingress = 1; nginx + ALB on EC2 = 2). Used for client IPs in rate limiting.
    trustProxy: Number(process.env.TRUST_PROXY ?? 1),
    logLevel: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
    // Refuse to boot in production with the dev placeholder secret.
    jwtSecret: isProd ? required('JWT_SECRET') : (process.env.JWT_SECRET ?? 'dev-only-insecure-secret'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
    databaseUrl: required('DATABASE_URL', isProd ? undefined : 'postgres://showtime:showtime@localhost:5432/showtime'),
    redisUrl: process.env.REDIS_URL ?? '',
    tmdb: {
      apiKey: required('TMDB_API_KEY', isProd ? undefined : 'missing'),
      baseUrl: process.env.TMDB_BASE_URL ?? 'https://api.themoviedb.org/3',
      cacheTtlSeconds: Number(process.env.TMDB_CACHE_TTL ?? 900),
    },
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:8080')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    maxProfilesPerAccount: Number(process.env.MAX_PROFILES ?? 5),
  };
}
