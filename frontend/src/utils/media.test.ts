import { describe, expect, it } from 'vitest';
import { image, parseTitleKey, pickTrailer, runtimeLabel, titleName } from './media';
import type { TitleDetail } from '../api/types';

describe('media helpers', () => {
  it('parses only well-formed title keys', () => {
    expect(parseTitleKey('movie-550')).toEqual({ type: 'movie', id: 550 });
    expect(parseTitleKey('tv-1399')).toEqual({ type: 'tv', id: 1399 });
    expect(parseTitleKey('person-1')).toBeNull();
    expect(parseTitleKey('movie-1;drop')).toBeNull();
  });

  it('prefers official trailers', () => {
    const v = pickTrailer([
      { key: 'a', site: 'YouTube', type: 'Teaser', official: true },
      { key: 'b', site: 'YouTube', type: 'Trailer', official: false },
      { key: 'c', site: 'YouTube', type: 'Trailer', official: true },
    ]);
    expect(v?.key).toBe('c');
  });

  it('formats runtimes for movies and series', () => {
    expect(runtimeLabel({ runtime: 135 } as TitleDetail)).toBe('2h 15m');
    expect(runtimeLabel({ number_of_seasons: 1 } as TitleDetail)).toBe('1 season');
  });

  it('handles missing data', () => {
    expect(image(null)).toBeUndefined();
    expect(titleName({ name: 'Show' })).toBe('Show');
  });
});
