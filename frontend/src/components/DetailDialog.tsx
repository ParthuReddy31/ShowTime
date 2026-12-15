import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Avatar, Box, Button, Chip, CircularProgress, Dialog, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbUpAltIcon from '@mui/icons-material/ThumbUpAlt';
import ThumbDownAltOutlinedIcon from '@mui/icons-material/ThumbDownAltOutlined';
import ThumbDownAltIcon from '@mui/icons-material/ThumbDownAlt';
import ShareIcon from '@mui/icons-material/Share';
import { useState } from 'react';
import { useDetail, useRate, useRatings, useSimilar, useToggleWatchlist, useWatchlist } from '../api/hooks';
import { image, matchPercent, mediaTypeOf, parseTitleKey, pickTrailer, runtimeLabel, titleName, year } from '../utils/media';
import TitleCard from './TitleCard';

export default function DetailDialog() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const ref = parseTitleKey(params.get('title'));
  const { data: d, isLoading, error } = useDetail(ref?.type, ref?.id);
  const { data: similar } = useSimilar(ref?.type, ref?.id);
  const { data: watchlist } = useWatchlist();
  const { data: ratings } = useRatings();
  const toggleList = useToggleWatchlist();
  const rate = useRate();
  const [copied, setCopied] = useState(false);

  const close = () => {
    const next = new URLSearchParams(params);
    next.delete('title');
    setParams(next);
  };

  if (!ref) return null;

  const inList = Boolean(watchlist?.some((w) => w.media_type === ref.type && w.media_id === ref.id));
  const myRating = ratings?.find((r) => r.media_type === ref.type && r.media_id === ref.id)?.rating ?? 0;
  const trailer = pickTrailer(d?.videos?.results);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <Dialog open onClose={close} maxWidth="md" fullWidth scroll="body" PaperProps={{ sx: { bgcolor: 'background.paper', overflow: 'hidden' } }}>
      <IconButton aria-label="Close" onClick={close} sx={{ position: 'absolute', right: 12, top: 12, zIndex: 2, bgcolor: 'rgba(0,0,0,.6)' }}>
        <CloseIcon />
      </IconButton>

      {isLoading && (
        <Box sx={{ height: 360, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      )}
      {error && <Alert severity="warning" sx={{ m: 3, mt: 8 }}>{error.message}</Alert>}

      {d && (
        <>
          <Box sx={{ position: 'relative', aspectRatio: '16 / 9', bgcolor: '#000' }}>
            {d.backdrop_path && <Box component="img" src={image(d.backdrop_path, 'w1280')} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, #141a22 0%, transparent 55%)' }} />
            <Stack spacing={2} sx={{ position: 'absolute', left: { xs: 16, md: 40 }, bottom: 24, right: 16 }}>
              <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 26, md: 40 } }}>{titleName(d)}</Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Button variant="contained" size="large" startIcon={<PlayArrowRoundedIcon />} disabled={!trailer} onClick={() => navigate(`/watch/${ref.type}/${ref.id}`)}>
                  {trailer ? 'Play trailer' : 'No trailer'}
                </Button>
                <Tooltip title={inList ? 'Remove from My List' : 'Add to My List'}>
                  <IconButton
                    aria-label={inList ? 'Remove from My List' : 'Add to My List'}
                    sx={{ border: '2px solid rgba(255,255,255,.5)' }}
                    disabled={toggleList.isPending}
                    onClick={() =>
                      toggleList.mutate({
                        inList,
                        item: { mediaType: ref.type, mediaId: ref.id, title: titleName(d), posterPath: d.poster_path, backdropPath: d.backdrop_path },
                      })
                    }
                  >
                    {inList ? <CheckIcon /> : <AddIcon />}
                  </IconButton>
                </Tooltip>
                <Tooltip title="I like this">
                  <IconButton aria-label="Like" sx={{ border: '2px solid rgba(255,255,255,.5)' }} onClick={() => rate.mutate({ mediaType: ref.type, mediaId: ref.id, rating: myRating === 1 ? 0 : 1 })}>
                    {myRating === 1 ? <ThumbUpAltIcon color="primary" /> : <ThumbUpAltOutlinedIcon />}
                  </IconButton>
                </Tooltip>
                <Tooltip title="Not for me">
                  <IconButton aria-label="Dislike" sx={{ border: '2px solid rgba(255,255,255,.5)' }} onClick={() => rate.mutate({ mediaType: ref.type, mediaId: ref.id, rating: myRating === -1 ? 0 : -1 })}>
                    {myRating === -1 ? <ThumbDownAltIcon color="secondary" /> : <ThumbDownAltOutlinedIcon />}
                  </IconButton>
                </Tooltip>
                <Tooltip title={copied ? 'Link copied' : 'Copy link'}>
                  <IconButton aria-label="Share" sx={{ border: '2px solid rgba(255,255,255,.5)' }} onClick={share}>
                    <ShareIcon />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
          </Box>

          <Box sx={{ px: { xs: 2, md: 5 }, pb: 4 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={4}>
              <Stack spacing={1.5} sx={{ flex: 2 }}>
                <Stack direction="row" spacing={1.5} sx={{ color: 'text.secondary', fontSize: 14 }}>
                  <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>{matchPercent(d.vote_average)}% match</Box>
                  <span>{year(d)}</span>
                  <span>{runtimeLabel(d)}</span>
                </Stack>
                {d.tagline && <Typography sx={{ fontStyle: 'italic', color: 'text.secondary' }}>{d.tagline}</Typography>}
                <Typography>{d.overview}</Typography>
              </Stack>
              <Stack spacing={1.5} sx={{ flex: 1 }}>
                <Stack direction="row" flexWrap="wrap" gap={0.75}>
                  {d.genres.map((g) => <Chip key={g.id} label={g.name} size="small" variant="outlined" />)}
                </Stack>
                {Boolean(d.credits?.cast.length) && (
                  <Stack spacing={1}>
                    <Typography variant="caption" color="text.secondary">Cast</Typography>
                    {d.credits!.cast.slice(0, 4).map((c) => (
                      <Stack key={c.id} direction="row" spacing={1} alignItems="center">
                        <Avatar src={image(c.profile_path, 'w300')} sx={{ width: 28, height: 28 }}>{c.name[0]}</Avatar>
                        <Typography variant="body2">{c.name}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Stack>

            {Boolean(similar?.results.length) && (
              <>
                <Typography variant="h6" sx={{ mt: 4, mb: 1.5 }}>More like this</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.5, '& > button': { width: '100%' } }}>
                  {similar!.results.filter((s) => s.poster_path).slice(0, 12).map((s) => (
                    <TitleCard key={s.id} mediaType={mediaTypeOf(s, ref.type)} id={s.id} name={titleName(s)} backdropPath={s.backdrop_path} posterPath={s.poster_path} variant="poster" />
                  ))}
                </Box>
              </>
            )}
          </Box>
        </>
      )}
    </Dialog>
  );
}
