export type MediaType = 'movie' | 'tv';

export interface Title {
  id: number;
  media_type?: MediaType;
  title?: string; // movies
  name?: string; // tv
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
}

export interface Paginated<T> {
  page: number;
  total_pages: number;
  results: T[];
}

export interface Genre {
  id: number;
  name: string;
}

export interface Video {
  key: string;
  site: string;
  type: string;
  official: boolean;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface TitleDetail extends Title {
  genres: Genre[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  tagline?: string;
  videos?: { results: Video[] };
  credits?: { cast: CastMember[] };
}

export interface Profile {
  id: number;
  name: string;
  avatar: string;
  is_kids: boolean;
  language: string;
}

export interface WatchlistEntry {
  media_type: MediaType;
  media_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
}

export interface ProgressEntry {
  media_type: MediaType;
  media_id: number;
  title: string;
  backdrop_path: string | null;
  position_sec: number;
  duration_sec: number;
}

export interface RatingEntry {
  media_type: MediaType;
  media_id: number;
  rating: -1 | 1;
}
