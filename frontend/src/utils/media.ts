import type { MediaType, Title, TitleDetail, Video } from '../api/types';

const IMG = 'https://image.tmdb.org/t/p';

export const image = (path: string | null | undefined, size: 'w300' | 'w500' | 'w780' | 'w1280' | 'original' = 'w500') =>
  path ? `${IMG}/${size}${path}` : undefined;

export const titleName = (t: Pick<Title, 'title' | 'name'>) => t.title ?? t.name ?? 'Untitled';

export const year = (t: Pick<Title, 'release_date' | 'first_air_date'>) =>
  (t.release_date ?? t.first_air_date ?? '').slice(0, 4);

// Movies don't carry media_type in list endpoints; the row knows which type it is fetching.
export const mediaTypeOf = (t: Title, fallback: MediaType): MediaType => t.media_type ?? fallback;

export const titleKey = (type: MediaType, id: number) => `${type}-${id}`;

export function parseTitleKey(key: string | null): { type: MediaType; id: number } | null {
  const match = key?.match(/^(movie|tv)-(\d+)$/);
  return match ? { type: match[1] as MediaType, id: Number(match[2]) } : null;
}

// Prefer official YouTube trailers, then teasers, then anything on YouTube.
export function pickTrailer(videos: Video[] = []): Video | undefined {
  const yt = videos.filter((v) => v.site === 'YouTube');
  return (
    yt.find((v) => v.type === 'Trailer' && v.official) ??
    yt.find((v) => v.type === 'Trailer') ??
    yt.find((v) => v.type === 'Teaser') ??
    yt[0]
  );
}

export function runtimeLabel(d: TitleDetail): string {
  if (d.number_of_seasons) return `${d.number_of_seasons} season${d.number_of_seasons > 1 ? 's' : ''}`;
  const minutes = d.runtime ?? d.episode_run_time?.[0];
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}

export const matchPercent = (voteAverage: number) => Math.round(voteAverage * 10);
