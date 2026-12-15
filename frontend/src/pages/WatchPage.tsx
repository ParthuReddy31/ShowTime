import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ReactPlayer from 'react-player/youtube';
import { Alert, Box, Button, CircularProgress, IconButton, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useDetail, useProgress, useSaveProgress } from '../api/hooks';
import type { MediaType } from '../api/types';
import { pickTrailer, titleName } from '../utils/media';

const SAVE_EVERY_SEC = 10;

export default function WatchPage() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const mediaType = type === 'tv' ? 'tv' : type === 'movie' ? 'movie' : undefined;
  const mediaId = Number(id) || undefined;
  const { data: d, isLoading, error } = useDetail(mediaType as MediaType | undefined, mediaId);
  const { data: progress } = useProgress();
  const save = useSaveProgress();
  const player = useRef<ReactPlayer>(null);
  const lastSaved = useRef(-SAVE_EVERY_SEC);
  const duration = useRef(0);

  const resumeAt = progress?.find((p) => p.media_type === mediaType && p.media_id === mediaId)?.position_sec ?? 0;
  const trailer = pickTrailer(d?.videos?.results);

  const persist = (position: number) => {
    if (!d || !mediaType) return;
    lastSaved.current = position;
    save.mutate({
      mediaType,
      mediaId: d.id,
      title: titleName(d),
      backdropPath: d.backdrop_path,
      positionSec: Math.floor(position),
      durationSec: Math.floor(duration.current),
    });
  };

  // Save the final position when the user leaves the page.
  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => () => {
    const pos = player.current?.getCurrentTime();
    if (pos) persistRef.current(pos);
  }, []);

  if (isLoading) return <Box sx={{ height: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#000' }}><CircularProgress /></Box>;
  if (error || !d) return <Alert severity="error" sx={{ m: 12 }}>{error?.message ?? 'Title not found'}</Alert>;

  return (
    <Box sx={{ position: 'fixed', inset: 0, bgcolor: '#000', zIndex: 1300 }}>
      <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, p: 2, display: 'flex', alignItems: 'center', gap: 1, zIndex: 2, background: 'linear-gradient(180deg, rgba(0,0,0,.8), transparent)' }}>
        <IconButton aria-label="Back" onClick={() => navigate(-1)}><ArrowBackIcon /></IconButton>
        <Typography variant="h6" noWrap>{titleName(d)}</Typography>
      </Box>
      {trailer ? (
        <ReactPlayer
          ref={player}
          url={`https://www.youtube.com/watch?v=${trailer.key}`}
          playing
          controls
          width="100%"
          height="100%"
          progressInterval={1000}
          config={{ playerVars: { modestbranding: 1, rel: 0, start: Math.floor(resumeAt) } }}
          onDuration={(sec) => { duration.current = sec; }}
          onStart={() => persist(resumeAt)}
          onProgress={({ playedSeconds }) => {
            if (playedSeconds - lastSaved.current >= SAVE_EVERY_SEC) persist(playedSeconds);
          }}
          onEnded={() => persist(duration.current)}
        />
      ) : (
        <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Box>
            <Typography sx={{ mb: 2 }}>No trailer is available for this title yet.</Typography>
            <Button variant="contained" onClick={() => navigate(-1)}>Go back</Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}
