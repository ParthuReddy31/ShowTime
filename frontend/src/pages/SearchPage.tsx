import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, InputAdornment, LinearProgress, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useSearch } from '../api/hooks';
import TitleCard from '../components/TitleCard';
import { mediaTypeOf, titleName } from '../utils/media';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get('q') ?? '');
  const q = params.get('q') ?? '';
  const { data, isFetching } = useSearch(q);

  // Debounce typing into the URL so searches are shareable but not fired on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (input.trim()) next.set('q', input.trim());
      else next.delete('q');
      if (next.toString() !== params.toString()) setParams(next, { replace: true });
    }, 350);
    return () => clearTimeout(t);
  }, [input, params, setParams]);

  const results = (data?.results ?? []).filter((r) => r.backdrop_path || r.poster_path);

  return (
    <Box sx={{ pt: 12, px: { xs: 2, md: 6 }, pb: 8 }}>
      <TextField
        fullWidth
        autoFocus
        placeholder="Search films and series"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
        sx={{ mb: 1, maxWidth: 720 }}
      />
      <Box sx={{ height: 4, mb: 3, maxWidth: 720 }}>{isFetching && <LinearProgress />}</Box>
      {q.length >= 2 && !isFetching && results.length === 0 && (
        <Typography color="text.secondary">No titles match “{q}”.</Typography>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 2, '& > button': { width: '100%' } }}>
        {results.map((t) => (
          <TitleCard key={`${t.media_type}-${t.id}`} mediaType={mediaTypeOf(t, 'movie')} id={t.id} name={titleName(t)} backdropPath={t.backdrop_path} posterPath={t.poster_path} />
        ))}
      </Box>
    </Box>
  );
}
