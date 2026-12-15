import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { useRow } from '../api/hooks';
import type { MediaType } from '../api/types';
import { image, matchPercent, titleKey, titleName, year } from '../utils/media';

export default function Hero({ mediaType }: { mediaType: MediaType }) {
  const { data, isLoading } = useRow({ kind: 'trending', mediaType });
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  // Pick a random title from the top of trending once per page load.
  const pick = useMemo(() => {
    const candidates = (data?.results ?? []).filter((t) => t.backdrop_path && t.overview).slice(0, 8);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }, [data]);

  if (isLoading) return <Skeleton variant="rectangular" sx={{ height: { xs: '60vh', md: '85vh' } }} />;
  if (!pick) return <Box sx={{ height: 96 }} />;

  const type = pick.media_type ?? mediaType;
  return (
    <Box sx={{ position: 'relative', height: { xs: '62vh', md: '88vh' }, minHeight: 420, mb: { xs: 0, md: -14 } }}>
      <Box
        component="img"
        src={image(pick.backdrop_path, 'original')}
        alt=""
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
      />
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(90deg, rgba(11,15,20,.92) 0%, rgba(11,15,20,.45) 45%, transparent 75%), linear-gradient(0deg, #0b0f14 0%, transparent 35%)',
        }}
      />
      <Stack spacing={2} sx={{ position: 'absolute', left: { xs: 16, md: 48 }, right: 16, bottom: { xs: '12%', md: '30%' }, maxWidth: 620 }}>
        <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: '.2em' }}>
          Trending this week
        </Typography>
        <Typography variant="h2" component="h1" sx={{ fontSize: { xs: 34, md: 56 }, lineHeight: 1.05, textShadow: '0 2px 20px rgba(0,0,0,.6)' }}>
          {titleName(pick)}
        </Typography>
        <Stack direction="row" spacing={1.5} sx={{ color: 'text.secondary', fontSize: 14 }}>
          <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>{matchPercent(pick.vote_average)}% match</Box>
          <span>{year(pick)}</span>
          <span>{type === 'tv' ? 'Series' : 'Film'}</span>
        </Stack>
        <Typography sx={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', color: 'text.primary', opacity: 0.9 }}>
          {pick.overview}
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <Button size="large" variant="contained" startIcon={<PlayArrowRoundedIcon />} onClick={() => navigate(`/watch/${type}/${pick.id}`)}>
            Play
          </Button>
          <Button
            size="large"
            variant="contained"
            color="inherit"
            startIcon={<InfoOutlinedIcon />}
            sx={{ bgcolor: 'rgba(255,255,255,.18)', color: 'text.primary', '&:hover': { bgcolor: 'rgba(255,255,255,.28)' } }}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set('title', titleKey(type, pick.id));
              setParams(next);
            }}
          >
            More info
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
