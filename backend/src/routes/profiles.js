import { Router } from 'express';
import { loadProfile } from '../middleware/auth.js';
import { mediaRef, newProfile, parse, progress, rating, watchlistItem } from '../validation.js';

export function profilesRouter({ repo, tmdb, config, metrics, logger }) {
  const router = Router();
  const withProfile = loadProfile(repo);

  router.get('/', async (req, res) => {
    res.json(await repo.listProfiles(req.accountId));
  });

  router.post('/', async (req, res) => {
    const data = parse(newProfile, req.body);
    const existing = await repo.listProfiles(req.accountId);
    if (existing.length >= config.maxProfilesPerAccount) {
      return res.status(422).json({ error: `Accounts are limited to ${config.maxProfilesPerAccount} profiles` });
    }
    const profile = await repo.createProfile(req.accountId, data);
    if (!profile) return res.status(409).json({ error: 'A profile with that name already exists' });
    return res.status(201).json(profile);
  });

  router.delete('/:profileId', withProfile, async (req, res) => {
    const all = await repo.listProfiles(req.accountId);
    if (all.length <= 1) return res.status(422).json({ error: 'You must keep at least one profile' });
    await repo.deleteProfile(req.accountId, req.profile.id);
    return res.status(204).end();
  });

  // --- My List ---
  router.get('/:profileId/watchlist', withProfile, async (req, res) => {
    res.json(await repo.listWatchlist(req.profile.id));
  });

  router.post('/:profileId/watchlist', withProfile, async (req, res) => {
    await repo.addToWatchlist(req.profile.id, parse(watchlistItem, req.body));
    metrics.businessEvents.inc({ event: 'watchlist_add' });
    res.status(204).end();
  });

  router.delete('/:profileId/watchlist/:mediaType/:mediaId', withProfile, async (req, res) => {
    const { mediaType, mediaId } = parse(mediaRef, req.params);
    await repo.removeFromWatchlist(req.profile.id, mediaType, mediaId);
    res.status(204).end();
  });

  // --- Continue watching ---
  router.get('/:profileId/progress', withProfile, async (req, res) => {
    res.json(await repo.listInProgress(req.profile.id));
  });

  router.put('/:profileId/progress', withProfile, async (req, res) => {
    const data = parse(progress, req.body);
    await repo.upsertProgress(req.profile.id, data);
    if (data.positionSec === 0) metrics.businessEvents.inc({ event: 'play_start' });
    res.status(204).end();
  });

  router.delete('/:profileId/progress/:mediaType/:mediaId', withProfile, async (req, res) => {
    const { mediaType, mediaId } = parse(mediaRef, req.params);
    await repo.clearProgress(req.profile.id, mediaType, mediaId);
    res.status(204).end();
  });

  // --- Ratings (thumbs up / down) ---
  router.get('/:profileId/ratings', withProfile, async (req, res) => {
    res.json(await repo.listRatings(req.profile.id));
  });

  router.put('/:profileId/ratings', withProfile, async (req, res) => {
    const { mediaType, mediaId, rating: value } = parse(rating, req.body);
    await repo.setRating(req.profile.id, mediaType, mediaId, value);
    metrics.businessEvents.inc({ event: value === 1 ? 'like' : value === -1 ? 'dislike' : 'unrate' });
    res.status(204).end();
  });

  // --- Personalised row: blends TMDB recommendations for the profile's strongest signals ---
  router.get('/:profileId/recommendations', withProfile, async (req, res) => {
    const kids = req.profile.is_kids;
    const seeds = await repo.recommendationSeeds(req.profile.id, 3);
    if (seeds.length === 0) {
      const fallback = await tmdb.trending('movie', { kids });
      return res.json({ personalised: false, results: fallback.results.map((r) => ({ ...r, media_type: 'movie' })) });
    }

    const exclude = await repo.dislikedKeys(req.profile.id);
    for (const s of seeds) exclude.add(`${s.media_type}:${s.media_id}`);

    const settled = await Promise.allSettled(seeds.map((s) => tmdb.recommendations(s.media_type, s.media_id)));
    const seen = new Set();
    const results = [];
    // Interleave so each seed contributes near the top instead of the first seed dominating.
    const lists = settled.map((r, i) =>
      r.status === 'fulfilled' ? r.value.results.map((x) => ({ ...x, media_type: x.media_type ?? seeds[i].media_type })) : [],
    );
    settled.filter((r) => r.status === 'rejected').forEach((r) => logger.warn({ err: r.reason?.message }, 'recommendation seed failed'));

    for (let i = 0; results.length < 20 && lists.some((l) => i < l.length); i += 1) {
      for (const list of lists) {
        const item = list[i];
        if (!item) continue;
        const key = `${item.media_type}:${item.id}`;
        if (seen.has(key) || exclude.has(key)) continue;
        if (kids && !tmdb.isKidsSafe(item, item.media_type)) continue;
        seen.add(key);
        results.push(item);
      }
    }
    return res.json({ personalised: true, results: results.slice(0, 20) });
  });

  return router;
}
