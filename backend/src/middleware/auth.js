import jwt from 'jsonwebtoken';

export function signToken(account, config) {
  return jwt.sign({ sub: String(account.id), email: account.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

export function requireAuth(config) {
  return (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      req.accountId = Number(payload.sub);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

// Resolves :profileId and guarantees it belongs to the logged-in account.
export function loadProfile(repo) {
  return async (req, res, next) => {
    const profileId = Number(req.params.profileId);
    if (!Number.isInteger(profileId) || profileId <= 0) {
      return res.status(400).json({ error: 'Invalid profile id' });
    }
    const profile = await repo.getProfile(req.accountId, profileId);
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    req.profile = profile;
    return next();
  };
}

// Catalog routes read the active profile from a header to apply kids filtering.
// An unknown/foreign profile id is rejected rather than silently treated as an adult profile.
export function profileContext(repo) {
  return async (req, res, next) => {
    req.kids = false;
    const raw = req.get('x-profile-id');
    if (!raw) return next();
    const profile = await repo.getProfile(req.accountId, Number(raw));
    if (!profile) return res.status(403).json({ error: 'Profile not accessible' });
    req.kids = profile.is_kids;
    return next();
  };
}
