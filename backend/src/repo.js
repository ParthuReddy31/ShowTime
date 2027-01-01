// All SQL lives here so routes can be tested against an in-memory fake.
export function createRepo(pool) {
  const q = (text, params) => pool.query(text, params);

  return {
    async ping() {
      await q('SELECT 1');
    },

    async createAccount(email, passwordHash) {
      const { rows } = await q(
        `INSERT INTO accounts (email, password_hash) VALUES ($1, $2)
         ON CONFLICT (email) DO NOTHING RETURNING id, email, created_at`,
        [email, passwordHash],
      );
      return rows[0] ?? null;
    },

    async findAccountByEmail(email) {
      const { rows } = await q('SELECT id, email, password_hash FROM accounts WHERE email = $1', [email]);
      return rows[0] ?? null;
    },

    // --- Refresh tokens (see migrations/002_refresh_tokens.sql) ---

    async createRefreshToken({ accountId, familyId, tokenHash, expiresAt }) {
      // Housekeeping: drop this account's expired tokens whenever it gets a new one.
      await q('DELETE FROM refresh_tokens WHERE account_id = $1 AND expires_at < now()', [accountId]);
      await q(
        `INSERT INTO refresh_tokens (account_id, family_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        [accountId, familyId, tokenHash, expiresAt],
      );
    },

    async findRefreshToken(tokenHash) {
      const { rows } = await q(
        `SELECT t.id, t.account_id, t.family_id, t.expires_at, t.used_at, t.revoked_at, a.email
         FROM refresh_tokens t JOIN accounts a ON a.id = t.account_id
         WHERE t.token_hash = $1`,
        [tokenHash],
      );
      return rows[0] ?? null;
    },

    // Atomic, so two requests racing with the same token can't both rotate it. True if this call won.
    async markRefreshTokenUsed(id) {
      const { rowCount } = await q(
        'UPDATE refresh_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL AND revoked_at IS NULL',
        [id],
      );
      return rowCount > 0;
    },

    async revokeRefreshFamily(familyId) {
      await q('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId]);
    },

    async listProfiles(accountId) {
      const { rows } = await q(
        'SELECT id, name, avatar, is_kids, language FROM profiles WHERE account_id = $1 ORDER BY id',
        [accountId],
      );
      return rows;
    },

    async getProfile(accountId, profileId) {
      const { rows } = await q(
        'SELECT id, name, avatar, is_kids, language FROM profiles WHERE account_id = $1 AND id = $2',
        [accountId, profileId],
      );
      return rows[0] ?? null;
    },

    async createProfile(accountId, { name, avatar, isKids, language }) {
      const { rows } = await q(
        `INSERT INTO profiles (account_id, name, avatar, is_kids, language)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (account_id, name) DO NOTHING
         RETURNING id, name, avatar, is_kids, language`,
        [accountId, name, avatar, isKids, language],
      );
      return rows[0] ?? null;
    },

    async deleteProfile(accountId, profileId) {
      const { rowCount } = await q('DELETE FROM profiles WHERE account_id = $1 AND id = $2', [accountId, profileId]);
      return rowCount > 0;
    },

    async listWatchlist(profileId) {
      const { rows } = await q(
        `SELECT media_type, media_id, title, poster_path, backdrop_path, added_at
         FROM watchlist WHERE profile_id = $1 ORDER BY added_at DESC`,
        [profileId],
      );
      return rows;
    },

    async addToWatchlist(profileId, item) {
      await q(
        `INSERT INTO watchlist (profile_id, media_type, media_id, title, poster_path, backdrop_path)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
        [profileId, item.mediaType, item.mediaId, item.title, item.posterPath, item.backdropPath],
      );
    },

    async removeFromWatchlist(profileId, mediaType, mediaId) {
      await q('DELETE FROM watchlist WHERE profile_id = $1 AND media_type = $2 AND media_id = $3', [
        profileId,
        mediaType,
        mediaId,
      ]);
    },

    async upsertProgress(profileId, p) {
      await q(
        `INSERT INTO watch_progress (profile_id, media_type, media_id, title, backdrop_path, position_sec, duration_sec)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (profile_id, media_type, media_id) DO UPDATE SET
           position_sec = EXCLUDED.position_sec, duration_sec = EXCLUDED.duration_sec,
           title = EXCLUDED.title, backdrop_path = EXCLUDED.backdrop_path, updated_at = now()`,
        [profileId, p.mediaType, p.mediaId, p.title, p.backdropPath, p.positionSec, p.durationSec],
      );
    },

    // "Continue watching" hides titles that are basically finished (>95%).
    async listInProgress(profileId, limit = 20) {
      const { rows } = await q(
        `SELECT media_type, media_id, title, backdrop_path, position_sec, duration_sec, updated_at
         FROM watch_progress
         WHERE profile_id = $1 AND (duration_sec = 0 OR position_sec < duration_sec * 0.95)
         ORDER BY updated_at DESC LIMIT $2`,
        [profileId, limit],
      );
      return rows;
    },

    async clearProgress(profileId, mediaType, mediaId) {
      await q('DELETE FROM watch_progress WHERE profile_id = $1 AND media_type = $2 AND media_id = $3', [
        profileId,
        mediaType,
        mediaId,
      ]);
    },

    async setRating(profileId, mediaType, mediaId, rating) {
      if (rating === 0) {
        await q('DELETE FROM ratings WHERE profile_id = $1 AND media_type = $2 AND media_id = $3', [
          profileId,
          mediaType,
          mediaId,
        ]);
        return;
      }
      await q(
        `INSERT INTO ratings (profile_id, media_type, media_id, rating) VALUES ($1, $2, $3, $4)
         ON CONFLICT (profile_id, media_type, media_id) DO UPDATE SET rating = EXCLUDED.rating, rated_at = now()`,
        [profileId, mediaType, mediaId, rating],
      );
    },

    async listRatings(profileId) {
      const { rows } = await q(
        'SELECT media_type, media_id, rating FROM ratings WHERE profile_id = $1',
        [profileId],
      );
      return rows;
    },

    // Seeds for recommendations: liked titles first, then recently watched, then list items.
    async recommendationSeeds(profileId, limit = 3) {
      const { rows } = await q(
        `SELECT media_type, media_id FROM (
           SELECT media_type, media_id, 1 AS prio, rated_at AS ts FROM ratings WHERE profile_id = $1 AND rating = 1
           UNION ALL
           SELECT media_type, media_id, 2, updated_at FROM watch_progress WHERE profile_id = $1
           UNION ALL
           SELECT media_type, media_id, 3, added_at FROM watchlist WHERE profile_id = $1
         ) s
         GROUP BY media_type, media_id
         ORDER BY MIN(prio), MAX(ts) DESC
         LIMIT $2`,
        [profileId, limit],
      );
      return rows;
    },

    async dislikedKeys(profileId) {
      const { rows } = await q(
        'SELECT media_type, media_id FROM ratings WHERE profile_id = $1 AND rating = -1',
        [profileId],
      );
      return new Set(rows.map((r) => `${r.media_type}:${r.media_id}`));
    },
  };
}
