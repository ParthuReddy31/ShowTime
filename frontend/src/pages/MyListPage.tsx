import { Box, CircularProgress, Typography } from '@mui/material';
import { useWatchlist } from '../api/hooks';
import TitleCard from '../components/TitleCard';

export default function MyListPage() {
  const { data, isLoading } = useWatchlist();

  return (
    <Box sx={{ pt: 12, px: { xs: 2, md: 6 }, pb: 8 }}>
      <Typography variant="h4" component="h1" sx={{ mb: 3, fontWeight: 800 }}>My List</Typography>
      {isLoading && <CircularProgress />}
      {data?.length === 0 && <Typography color="text.secondary">Nothing here yet. Use the + button on any title to save it for later.</Typography>}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 2, '& > button': { width: '100%' } }}>
        {data?.map((w) => (
          <TitleCard key={`${w.media_type}-${w.media_id}`} mediaType={w.media_type} id={w.media_id} name={w.title} backdropPath={w.backdrop_path} posterPath={w.poster_path} />
        ))}
      </Box>
    </Box>
  );
}
