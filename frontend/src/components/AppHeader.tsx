import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { AppBar, Box, Chip, IconButton, Menu, MenuItem, Stack, Toolbar, Typography, ListItemIcon } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import LogoutIcon from '@mui/icons-material/Logout';
import SwitchAccountIcon from '@mui/icons-material/SwitchAccount';
import { useAuth } from '../context/AuthContext';
import ProfileAvatar from './ProfileAvatar';

const LINKS = [
  { to: '/browse', label: 'Home' },
  { to: '/browse/tv', label: 'Series' },
  { to: '/browse/movie', label: 'Movies' },
  { to: '/my-list', label: 'My List' },
];

export function Logo() {
  return (
    <Typography component="span" sx={{ fontWeight: 900, fontSize: 22, letterSpacing: '-0.03em', userSelect: 'none' }}>
      Show<Box component="span" sx={{ color: 'primary.main' }}>Time</Box>
    </Typography>
  );
}

export default function AppHeader() {
  const { profile, logout, selectProfile } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <AppBar
      elevation={0}
      sx={{
        transition: 'background-color .3s',
        bgcolor: scrolled ? 'rgba(11,15,20,.96)' : 'transparent',
        backgroundImage: scrolled ? 'none' : 'linear-gradient(180deg, rgba(0,0,0,.7), transparent)',
        backdropFilter: scrolled ? 'blur(8px)' : 'none',
      }}
    >
      <Toolbar sx={{ gap: 3, px: { xs: 2, md: 6 } }}>
        <Box onClick={() => navigate('/browse')} sx={{ cursor: 'pointer' }}>
          <Logo />
        </Box>
        <Stack direction="row" spacing={2.5} sx={{ display: { xs: 'none', md: 'flex' }, flexGrow: 1 }}>
          {LINKS.map((l) => (
            <Typography
              key={l.to}
              component={NavLink}
              to={l.to}
              end
              sx={{ color: 'text.secondary', textDecoration: 'none', fontSize: 14, '&.active': { color: 'text.primary', fontWeight: 700 }, '&:hover': { color: 'text.primary' } }}
            >
              {l.label}
            </Typography>
          ))}
        </Stack>
        <Box sx={{ flexGrow: { xs: 1, md: 0 } }} />
        {profile?.is_kids && <Chip size="small" color="secondary" label="Kids" />}
        <IconButton aria-label="Search" onClick={() => navigate('/search')}>
          <SearchIcon />
        </IconButton>
        {profile && (
          <IconButton aria-label="Account menu" onClick={(e) => setAnchor(e.currentTarget)} sx={{ p: 0.5 }}>
            <ProfileAvatar profile={profile} size={32} />
          </IconButton>
        )}
        <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
          {LINKS.map((l) => (
            <MenuItem key={l.to} sx={{ display: { md: 'none' } }} onClick={() => { setAnchor(null); navigate(l.to); }}>
              {l.label}
            </MenuItem>
          ))}
          <MenuItem onClick={() => { setAnchor(null); selectProfile(null); navigate('/profiles'); }}>
            <ListItemIcon><SwitchAccountIcon fontSize="small" /></ListItemIcon>Switch profile
          </MenuItem>
          <MenuItem onClick={() => { setAnchor(null); logout(); }}>
            <ListItemIcon><LogoutIcon fontSize="small" /></ListItemIcon>Sign out
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
