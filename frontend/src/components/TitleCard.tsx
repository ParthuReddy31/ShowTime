import { Box, LinearProgress, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import type { MediaType } from '../api/types';
import { image, titleKey } from '../utils/media';

interface Props {
  mediaType: MediaType;
  id: number;
  name: string;
  backdropPath: string | null;
  posterPath?: string | null;
  progress?: number; // 0..1
  rank?: number;
  variant?: 'backdrop' | 'poster';
}

export default function TitleCard({ mediaType, id, name, backdropPath, posterPath, progress, rank, variant = 'backdrop' }: Props) {
  const [params, setParams] = useSearchParams();
  const src = variant === 'poster' ? image(posterPath ?? backdropPath, 'w300') : image(backdropPath ?? posterPath, 'w500');

  const open = () => {
    const next = new URLSearchParams(params);
    next.set('title', titleKey(mediaType, id));
    setParams(next);
  };

  return (
    <Box
      component="button"
      onClick={open}
      aria-label={`Open ${name}`}
      sx={{
        all: 'unset',
        cursor: 'pointer',
        position: 'relative',
        flex: '0 0 auto',
        width: variant === 'poster' ? { xs: 130, md: 170 } : { xs: 220, md: 280 },
        aspectRatio: variant === 'poster' ? '2 / 3' : '16 / 9',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        scrollSnapAlign: 'start',
        transition: 'transform .25s ease, box-shadow .25s ease',
        '&:hover, &:focus-visible': { transform: 'scale(1.06)', zIndex: 2, boxShadow: '0 12px 30px rgba(0,0,0,.6)' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
      }}
    >
      {src ? (
        <Box component="img" src={src} alt="" loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <Box sx={{ p: 2, height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Typography variant="body2">{name}</Typography>
        </Box>
      )}
      {variant === 'backdrop' && src && (
        <Typography
          variant="body2"
          sx={{ position: 'absolute', left: 10, right: 10, bottom: progress !== undefined ? 14 : 8, fontWeight: 700, textShadow: '0 1px 6px rgba(0,0,0,.9)' }}
          noWrap
        >
          {name}
        </Typography>
      )}
      {rank !== undefined && (
        <Typography sx={{ position: 'absolute', top: 6, left: 8, fontWeight: 900, fontSize: 28, lineHeight: 1, color: 'primary.main', textShadow: '0 2px 8px rgba(0,0,0,.9)' }}>
          {rank}
        </Typography>
      )}
      {progress !== undefined && (
        <LinearProgress variant="determinate" value={Math.min(100, progress * 100)} sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 }} />
      )}
    </Box>
  );
}
