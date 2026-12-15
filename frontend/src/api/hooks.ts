import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { useAuth } from '../context/AuthContext';
import type { Genre, MediaType, Paginated, Profile, ProgressEntry, RatingEntry, Title, TitleDetail, WatchlistEntry } from './types';

export type RowSource =
  | { kind: 'trending'; mediaType: MediaType }
  | { kind: 'category'; mediaType: MediaType; category: string }
  | { kind: 'genre'; mediaType: MediaType; genreId: number };

function rowPath(s: RowSource) {
  if (s.kind === 'trending') return `/catalog/${s.mediaType}/trending`;
  if (s.kind === 'category') return `/catalog/${s.mediaType}/category/${s.category}`;
  return `/catalog/${s.mediaType}/genre/${s.genreId}`;
}

export const useRow = (source: RowSource, enabled = true) =>
  useQuery({
    queryKey: ['row', source],
    queryFn: () => api<Paginated<Title>>(rowPath(source)),
    enabled,
    staleTime: 10 * 60_000,
  });

export const useGenres = (mediaType: MediaType) =>
  useQuery({
    queryKey: ['genres', mediaType],
    queryFn: () => api<{ genres: Genre[] }>(`/catalog/${mediaType}/genres`).then((r) => r.genres),
    staleTime: Infinity,
  });

export const useDetail = (type?: MediaType, id?: number) =>
  useQuery({
    queryKey: ['detail', type, id],
    queryFn: () => api<TitleDetail>(`/catalog/${type}/${id}`),
    enabled: Boolean(type && id),
  });

export const useSimilar = (type?: MediaType, id?: number) =>
  useQuery({
    queryKey: ['similar', type, id],
    queryFn: () => api<Paginated<Title>>(`/catalog/${type}/${id}/similar`),
    enabled: Boolean(type && id),
  });

export const useSearch = (q: string) =>
  useQuery({
    queryKey: ['search', q],
    queryFn: () => api<Paginated<Title>>(`/catalog/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
    placeholderData: (prev) => prev,
  });

// ---------- profile-scoped ----------
function useProfileId() {
  return useAuth().profile?.id;
}

export const useProfiles = () =>
  useQuery({ queryKey: ['profiles'], queryFn: () => api<Profile[]>('/profiles'), enabled: Boolean(useAuth().token) });

export function useCreateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; avatar: string; isKids: boolean }) => api<Profile>('/profiles', { method: 'POST', json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profiles'] }),
  });
}

export function useDeleteProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profiles'] }),
  });
}

export function useWatchlist() {
  const pid = useProfileId();
  return useQuery({
    queryKey: ['watchlist', pid],
    queryFn: () => api<WatchlistEntry[]>(`/profiles/${pid}/watchlist`),
    enabled: Boolean(pid),
  });
}

export function useToggleWatchlist() {
  const pid = useProfileId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ inList, item }: { inList: boolean; item: { mediaType: MediaType; mediaId: number; title: string; posterPath: string | null; backdropPath: string | null } }) =>
      inList
        ? api<void>(`/profiles/${pid}/watchlist/${item.mediaType}/${item.mediaId}`, { method: 'DELETE' })
        : api<void>(`/profiles/${pid}/watchlist`, { method: 'POST', json: item }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['watchlist', pid] });
      qc.invalidateQueries({ queryKey: ['recommendations', pid] });
    },
  });
}

export function useProgress() {
  const pid = useProfileId();
  return useQuery({
    queryKey: ['progress', pid],
    queryFn: () => api<ProgressEntry[]>(`/profiles/${pid}/progress`),
    enabled: Boolean(pid),
  });
}

export function useSaveProgress() {
  const pid = useProfileId();
  return useMutation({
    mutationFn: (body: { mediaType: MediaType; mediaId: number; title: string; backdropPath: string | null; positionSec: number; durationSec: number }) =>
      api<void>(`/profiles/${pid}/progress`, { method: 'PUT', json: body }),
  });
}

export function useRatings() {
  const pid = useProfileId();
  return useQuery({
    queryKey: ['ratings', pid],
    queryFn: () => api<RatingEntry[]>(`/profiles/${pid}/ratings`),
    enabled: Boolean(pid),
  });
}

export function useRate() {
  const pid = useProfileId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { mediaType: MediaType; mediaId: number; rating: -1 | 0 | 1 }) =>
      api<void>(`/profiles/${pid}/ratings`, { method: 'PUT', json: body }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['ratings', pid] });
      qc.invalidateQueries({ queryKey: ['recommendations', pid] });
    },
  });
}

export function useRecommendations() {
  const pid = useProfileId();
  return useQuery({
    queryKey: ['recommendations', pid],
    queryFn: () => api<{ personalised: boolean; results: Title[] }>(`/profiles/${pid}/recommendations`),
    enabled: Boolean(pid),
    staleTime: 5 * 60_000,
  });
}

export const useLoginPosters = () =>
  useQuery({
    queryKey: ['public-posters'],
    queryFn: () => api<{ posters: string[] }>('/public/posters').then((r) => r.posters),
    staleTime: 60 * 60_000,
    retry: false,
  });
