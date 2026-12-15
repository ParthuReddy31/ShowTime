import { useRef, type ReactNode } from 'react';
import { Box, IconButton, Skeleton, Stack, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useInView } from '../hooks/useInView';

interface Props {
  title: string;
  subtitle?: string;
  loading?: boolean;
  empty?: boolean;
  children: ReactNode;
}

export function RowShell({ title, subtitle, loading, empty, children }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.85, behavior: 'smooth' });

  if (empty && !loading) return null;

  return (
    <Box component="section" sx={{ position: 'relative', '&:hover .row-arrow': { opacity: 1 } }}>
      <Stack direction="row" alignItems="baseline" spacing={1.5} sx={{ px: { xs: 2, md: 6 }, mb: 1 }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="primary.main">
            {subtitle}
          </Typography>
        )}
      </Stack>
      <Box
        ref={scroller}
        sx={{
          display: 'flex',
          gap: 1,
          overflowX: 'auto',
          overflowY: 'visible',
          scrollSnapType: 'x mandatory',
          scrollPaddingLeft: { xs: 16, md: 48 },
          px: { xs: 2, md: 6 },
          py: 2,
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {loading
          ? Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} variant="rounded" sx={{ flex: '0 0 auto', width: { xs: 220, md: 280 }, aspectRatio: '16/9', height: 'auto' }} />
            ))
          : children}
      </Box>
      {[-1, 1].map((dir) => (
        <IconButton
          key={dir}
          className="row-arrow"
          aria-label={dir === -1 ? 'Scroll left' : 'Scroll right'}
          onClick={() => scroll(dir as 1 | -1)}
          sx={{
            display: { xs: 'none', md: 'flex' },
            position: 'absolute',
            top: '50%',
            [dir === -1 ? 'left' : 'right']: 4,
            opacity: 0,
            transition: 'opacity .2s',
            bgcolor: 'rgba(11,15,20,.8)',
            '&:hover': { bgcolor: 'rgba(11,15,20,.95)' },
            zIndex: 3,
          }}
        >
          {dir === -1 ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </IconButton>
      ))}
    </Box>
  );
}

// Defers rendering (and therefore fetching) until the row is close to the viewport.
export function LazyRow({ render, minHeight = 200 }: { render: () => ReactNode; minHeight?: number }) {
  const [ref, inView] = useInView<HTMLDivElement>('400px');
  return <div ref={ref} style={{ minHeight: inView ? undefined : minHeight }}>{inView && render()}</div>;
}
