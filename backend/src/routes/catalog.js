import { Router } from 'express';
import { z } from 'zod';
import { CATEGORIES } from '../services/tmdb.js';
import { mediaType, page, parse } from '../validation.js';

const id = z.coerce.number().int().positive();

export function catalogRouter({ tmdb }) {
  const router = Router();

  router.get('/search', async (req, res) => {
    const query = parse(z.string().trim().min(1).max(100), req.query.q);
    res.json(await tmdb.search(query, { kids: req.kids, page: parse(page, req.query.page) }));
  });

  router.get('/:mediaType/genres', async (req, res) => {
    res.json(await tmdb.genres(parse(mediaType, req.params.mediaType)));
  });

  router.get('/:mediaType/trending', async (req, res) => {
    const type = parse(mediaType, req.params.mediaType);
    res.json(await tmdb.trending(type, { kids: req.kids, page: parse(page, req.query.page) }));
  });

  router.get('/:mediaType/category/:category', async (req, res) => {
    const type = parse(mediaType, req.params.mediaType);
    const category = parse(z.enum(CATEGORIES[type]), req.params.category);
    res.json(await tmdb.byCategory(type, category, { kids: req.kids, page: parse(page, req.query.page) }));
  });

  router.get('/:mediaType/genre/:genreId', async (req, res) => {
    const type = parse(mediaType, req.params.mediaType);
    res.json(await tmdb.byGenre(type, parse(id, req.params.genreId), { kids: req.kids, page: parse(page, req.query.page) }));
  });

  router.get('/:mediaType/:id', async (req, res) => {
    res.json(await tmdb.detail(parse(mediaType, req.params.mediaType), parse(id, req.params.id), { kids: req.kids }));
  });

  router.get('/:mediaType/:id/similar', async (req, res) => {
    res.json(await tmdb.similar(parse(mediaType, req.params.mediaType), parse(id, req.params.id), { kids: req.kids }));
  });

  return router;
}

// Unauthenticated: the login page backdrop. Returns bare poster paths only, never full TMDB payloads.
export function publicRouter({ tmdb }) {
  const router = Router();
  const POSTER_PATH = /^\/[\w-]+\.(jpg|png)$/;

  router.get('/posters', async (_req, res) => {
    const pages = await Promise.all([tmdb.trending('movie'), tmdb.trending('tv')]);
    const posters = pages
      .flatMap((p) => p.results ?? [])
      .filter((t) => !t.adult && POSTER_PATH.test(t.poster_path ?? ''))
      .map((t) => t.poster_path);
    res.set('Cache-Control', 'public, max-age=3600').json({ posters: [...new Set(posters)].slice(0, 40) });
  });

  return router;
}
