// Refresh-token sessions kept in an httpOnly cookie.
//
// The browser holds two things:
//   - a short-lived access token (JWT, minutes) in JavaScript memory only, sent as "Authorization: Bearer";
//   - a long-lived refresh token in an httpOnly cookie that scripts can't read, sent only to /api/auth.
// An injected script can at most use the access token until it expires; it can never steal the session.
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const REFRESH_COOKIE = 'sv_refresh';
const COOKIE_PATH = '/api/auth'; // the cookie is never sent to catalog or profile routes
// Two tabs refreshing at the same moment both present the same token. The loser of that race
// gets a new access token (the winner's response already set the new cookie) instead of being
// treated as a thief, if it arrives within this window.
const REUSE_GRACE_MS = 30_000;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function createSessions({ repo, config, metrics }) {
  const maxAgeMs = config.refreshTokenDays * 24 * 60 * 60 * 1000;
  const cookieOptions = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'strict', // never sent on cross-site requests, which blocks CSRF against /refresh and /logout
    path: COOKIE_PATH,
  };

  async function issue(res, accountId, familyId = randomUUID()) {
    const token = randomBytes(32).toString('base64url');
    await repo.createRefreshToken({
      accountId,
      familyId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + maxAgeMs),
    });
    res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge: maxAgeMs });
  }

  function clear(res) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
  }

  const withinGrace = (row) => row.used_at && Date.now() - new Date(row.used_at).getTime() < REUSE_GRACE_MS;

  // Rotates the cookie and returns the account, or null when there is no valid session.
  async function refresh(req, res) {
    const token = readCookie(req, REFRESH_COOKIE);
    if (!token) return null;
    const hash = sha256(token);
    let row = await repo.findRefreshToken(hash);
    if (!row || row.revoked_at || new Date(row.expires_at) <= new Date()) return null;
    const account = { id: row.account_id, email: row.email };

    if (!row.used_at && (await repo.markRefreshTokenUsed(row.id))) {
      await issue(res, row.account_id, row.family_id);
      return account;
    }

    // Already used: either a parallel request just rotated it, or an old copy is being replayed.
    row = await repo.findRefreshToken(hash);
    if (row && !row.revoked_at && withinGrace(row)) return account;
    if (row) await repo.revokeRefreshFamily(row.family_id);
    metrics.businessEvents.inc({ event: 'refresh_token_reuse' });
    return null;
  }

  async function revoke(req) {
    const token = readCookie(req, REFRESH_COOKIE);
    if (!token) return;
    const row = await repo.findRefreshToken(sha256(token));
    if (row) await repo.revokeRefreshFamily(row.family_id);
  }

  return { issue, clear, refresh, revoke };
}
