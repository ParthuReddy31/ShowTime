import { Stack } from '@mui/material';
import { useGenres } from '../api/hooks';
import type { MediaType } from '../api/types';
import Hero from '../components/Hero';
import { CatalogRow, ContinueWatchingRow, MyListRow, RecommendedRow } from '../components/Rows';
import { LazyRow } from '../components/TitleRow';

const CATEGORY_ROWS: Record<MediaType, { title: string; category: string }[]> = {
  movie: [
    { title: 'Popular films', category: 'popular' },
    { title: 'Critically acclaimed', category: 'top_rated' },
    { title: 'In cinemas now', category: 'now_playing' },
    { title: 'Coming soon', category: 'upcoming' },
  ],
  tv: [
    { title: 'Popular series', category: 'popular' },
    { title: 'Top rated series', category: 'top_rated' },
    { title: 'New episodes this week', category: 'on_the_air' },
  ],
};

// `mediaType` undefined = mixed home page.
export default function BrowsePage({ mediaType }: { mediaType?: MediaType }) {
  const primary: MediaType = mediaType ?? 'movie';
  const { data: genres } = useGenres(primary);

  return (
    <Stack spacing={{ xs: 1, md: 2 }} sx={{ pb: 8 }}>
      <Hero mediaType={primary} />
      <Stack spacing={{ xs: 1, md: 2 }} sx={{ position: 'relative', zIndex: 1 }}>
        {!mediaType && <ContinueWatchingRow />}
        {!mediaType && <RecommendedRow />}
        <CatalogRow title={`Top 10 ${primary === 'tv' ? 'series' : 'films'} this week`} source={{ kind: 'trending', mediaType: primary }} ranked />
        {!mediaType && <MyListRow />}
        {!mediaType && <CatalogRow title="Trending series" source={{ kind: 'trending', mediaType: 'tv' }} />}
        {CATEGORY_ROWS[primary].map((r) => (
          <LazyRow key={r.category} render={() => <CatalogRow title={r.title} source={{ kind: 'category', mediaType: primary, category: r.category }} />} />
        ))}
        {genres?.map((g) => (
          <LazyRow key={g.id} render={() => <CatalogRow title={g.name} source={{ kind: 'genre', mediaType: primary, genreId: g.id }} />} />
        ))}
      </Stack>
    </Stack>
  );
}
