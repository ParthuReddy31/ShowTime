import { useState, type FormEvent } from 'react';
import { Alert, Box, Button, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { keyframes } from '@mui/material/styles';
import { Logo } from '../components/AppHeader';
import { useLoginPosters } from '../api/hooks';
import { image } from '../utils/media';

const drift = keyframes`from { transform: translateY(0); } to { transform: translateY(-50%); }`;

// Columns hold the poster list twice so translating by -50% loops seamlessly.
function PosterWall() {
  const { data: posters } = useLoginPosters();
  if (!posters || posters.length < 6) return null;

  const columns = Array.from({ length: 8 }, (_, c) => {
    const col = posters.filter((_, i) => i % 8 === c);
    return col.length ? col : posters.slice(c % posters.length, (c % posters.length) + 3);
  });

  return (
    <Box aria-hidden sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <Box
        sx={{
          position: 'absolute',
          inset: '-25%',
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 2,
          transform: 'rotate(-8deg)',
          opacity: 0.9,
        }}
      >
        {columns.map((col, c) => (
          <Box
            key={c}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              animation: `${drift} ${200 + (c % 3) * 45}s linear infinite`,
              animationDirection: c % 2 ? 'reverse' : 'normal',
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}
          >
            {[...col, ...col, ...col, ...col].map((p, i) => (
              <Box
                key={i}
                component="img"
                src={image(p, 'w300')}
                alt=""
                loading="lazy"
                sx={{ width: '100%', aspectRatio: '2 / 3', objectFit: 'cover', borderRadius: 1.5, display: 'block' }}
              />
            ))}
          </Box>
        ))}
      </Box>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse at center, rgba(11,15,20,.55) 0%, rgba(11,15,20,.25) 60%, rgba(11,15,20,.45) 100%)',
        }}
      />
    </Box>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password, mode);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        px: 2,
        background: 'radial-gradient(1200px 600px at 20% 10%, rgba(45,212,191,.18), transparent), radial-gradient(900px 500px at 90% 90%, rgba(245,158,11,.12), transparent), #0b0f14',
      }}
    >
      <PosterWall />
      <Paper component="form" onSubmit={submit} sx={{ position: 'relative', zIndex: 1, p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 420, bgcolor: 'rgba(20,26,34,.85)', backdropFilter: 'blur(10px)' }}>
        <Stack spacing={3}>
          <Box sx={{ textAlign: 'center' }}><Logo /></Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField
            label="Password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            inputProps={{ minLength: 8 }}
            helperText={mode === 'register' ? 'At least 8 characters' : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" size="large" variant="contained" disabled={busy}>
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </Button>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            {mode === 'login' ? 'New to ShowTime? ' : 'Already have an account? '}
            <Link component="button" type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
              {mode === 'login' ? 'Sign up now' : 'Sign in'}
            </Link>
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
