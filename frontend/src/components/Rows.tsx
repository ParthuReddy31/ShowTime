import { useProgress, useRecommendations, useRow, useWatchlist, type RowSource } from '../api/hooks';
import { mediaTypeOf, titleName } from '../utils/media';
import TitleCard from './TitleCard';
import { RowShell } from './TitleRow';

export function CatalogRow({ title, source, ranked }: { title: string; source: RowSource; ranked?: boolean }) {
  const { data, isLoading, isError } = useRow(source);
  const items = (data?.results ?? []).filter((t) => t.backdrop_path || t.poster_path);
  const shown = ranked ? items.slice(0, 10) : items;

  return (
    <RowShell title={title} loading={isLoading} empty={isError || shown.length === 0}>
      {shown.map((t, i) => (
        <TitleCard
          key={t.id}
          mediaType={mediaTypeOf(t, source.mediaType)}
          id={t.id}
          name={titleName(t)}
          backdropPath={t.backdrop_path}
          posterPath={t.poster_path}
          variant={ranked ? 'poster' : 'backdrop'}
          rank={ranked ? i + 1 : undefined}
        />
      ))}
    </RowShell>
  );
}

export function ContinueWatchingRow() {
  const { data, isLoading } = useProgress();
  return (
    <RowShell title="Continue watching" loading={isLoading} empty={!data?.length}>
      {data?.map((p) => (
        <TitleCard
          key={`${p.media_type}-${p.media_id}`}
          mediaType={p.media_type}
          id={p.media_id}
          name={p.title}
          backdropPath={p.backdrop_path}
          progress={p.duration_sec ? p.position_sec / p.duration_sec : 0}
        />
      ))}
    </RowShell>
  );
}

export function MyListRow() {
  const { data, isLoading } = useWatchlist();
  return (
    <RowShell title="My List" loading={isLoading} empty={!data?.length}>
      {data?.map((w) => (
        <TitleCard key={`${w.media_type}-${w.media_id}`} mediaType={w.media_type} id={w.media_id} name={w.title} backdropPath={w.backdrop_path} posterPath={w.poster_path} />
      ))}
    </RowShell>
  );
}

export function RecommendedRow() {
  const { data, isLoading } = useRecommendations();
  const items = (data?.results ?? []).filter((t) => t.backdrop_path);
  return (
    <RowShell
      title={data?.personalised ? 'Picked for you' : 'Start here'}
      subtitle={data?.personalised ? 'Based on what you like and watch' : 'Like a few titles to personalise this row'}
      loading={isLoading}
      empty={!items.length}
    >
      {items.map((t) => (
        <TitleCard key={`${t.media_type}-${t.id}`} mediaType={mediaTypeOf(t, 'movie')} id={t.id} name={titleName(t)} backdropPath={t.backdrop_path} />
      ))}
    </RowShell>
  );
}
