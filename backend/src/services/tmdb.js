export const MEDIA_TYPES = ['movie', 'tv'];
export const CATEGORIES = {
  movie: ['popular', 'top_rated', 'now_playing', 'upcoming'],
  tv: ['popular', 'top_rated', 'on_the_air', 'airing_today'],
};

// TMDB genre ids considered child-safe for kids profiles.
const KIDS_GENRES = { movie: [16, 10751], tv: [10762, 16] };
const KIDS_SORT = {
  popular: 'popularity.desc',
  top_rated: 'vote_average.desc',
  now_playing: 'primary_release_date.desc',
  upcoming: 'primary_release_date.desc',
  on_the_air: 'first_air_date.desc',
  airing_today: 'first_air_date.desc',
};

export class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createTmdbClient({ apiKey, baseUrl, cacheTtlSeconds }, cache, metrics, fetchImpl = fetch) {
  async function get(path, params = {}) {
    const search = new URLSearchParams({ include_adult: 'false', ...params });
    search.sort(); // stable cache keys regardless of param order
    const cacheKey = `tmdb:${path}?${search}`;

    const cached = await cache.get(cacheKey);
    if (cached) {
      metrics.tmdbCache.inc({ result: 'hit' });
      return JSON.parse(cached);
    }
    metrics.tmdbCache.inc({ result: 'miss' });

    search.set('api_key', apiKey);
    const end = metrics.tmdbUpstream.startTimer();
    let res;
    try {
      res = await fetchImpl(`${baseUrl}${path}?${search}`, { signal: AbortSignal.timeout(5000) });
    } catch (err) {
      end({ status: 'error' });
      throw new UpstreamError(502, `TMDB unreachable: ${err.message}`);
    }
    end({ status: String(res.status) });

    if (res.status === 404) throw new UpstreamError(404, 'Title not found');
    if (!res.ok) throw new UpstreamError(502, `TMDB responded ${res.status}`);

    const body = await res.json();
    await cache.set(cacheKey, JSON.stringify(body), cacheTtlSeconds);
    return body;
  }

  function kidsDiscover(mediaType, extra) {
    const params = { with_genres: KIDS_GENRES[mediaType].join('|'), 'vote_count.gte': '50', ...extra };
    if (mediaType === 'movie') {
      params.certification_country = 'US';
      params['certification.lte'] = 'PG';
    }
    return get(`/discover/${mediaType}`, params);
  }

  function isKidsSafe(item, mediaType) {
    if (item.adult) return false;
    const genres = item.genre_ids ?? item.genres?.map((g) => g.id) ?? [];
    return genres.some((g) => KIDS_GENRES[mediaType].includes(g));
  }

  return {
    genres: (mediaType) => get(`/genre/${mediaType}/list`),

    trending: (mediaType, { kids, page = 1 } = {}) =>
      kids ? kidsDiscover(mediaType, { sort_by: 'popularity.desc', page }) : get(`/trending/${mediaType}/week`, { page }),

    byCategory: (mediaType, category, { kids, page = 1 } = {}) =>
      kids ? kidsDiscover(mediaType, { sort_by: KIDS_SORT[category], page }) : get(`/${mediaType}/${category}`, { page }),

    byGenre: (mediaType, genreId, { kids, page = 1 } = {}) => {
      if (kids && !KIDS_GENRES[mediaType].includes(genreId)) {
        return kidsDiscover(mediaType, { with_genres: `${genreId}`, sort_by: 'popularity.desc', page });
      }
      return get(`/discover/${mediaType}`, { with_genres: String(genreId), sort_by: 'popularity.desc', page });
    },

    async detail(mediaType, id, { kids } = {}) {
      const body = await get(`/${mediaType}/${id}`, { append_to_response: 'videos,credits' });
      if (kids && !isKidsSafe(body, mediaType)) throw new UpstreamError(403, 'Not available on kids profiles');
      return body;
    },

    async similar(mediaType, id, { kids } = {}) {
      const body = await get(`/${mediaType}/${id}/recommendations`);
      if (kids) body.results = body.results.filter((r) => isKidsSafe(r, mediaType));
      return body;
    },

    async search(query, { kids, page = 1 } = {}) {
      const body = await get('/search/multi', { query, page });
      body.results = body.results.filter(
        (r) => MEDIA_TYPES.includes(r.media_type) && (!kids || isKidsSafe(r, r.media_type)),
      );
      return body;
    },

    recommendations: (mediaType, id) => get(`/${mediaType}/${id}/recommendations`),
    isKidsSafe,
  };
}
