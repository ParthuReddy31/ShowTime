import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, ButtonBase, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, Stack, Switch, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useCreateProfile, useDeleteProfile, useProfiles } from '../api/hooks';
import { useAuth } from '../context/AuthContext';
import ProfileAvatar from '../components/ProfileAvatar';
import { Logo } from '../components/AppHeader';
import { AVATAR_COLORS } from '../theme';

export default function ProfilesPage() {
  const { data: profiles, isLoading } = useProfiles();
  const { selectProfile } = useAuth();
  const navigate = useNavigate();
  const [managing, setManaging] = useState(false);
  const [creating, setCreating] = useState(false);
  const del = useDeleteProfile();

  if (isLoading) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, px: 2, py: 6 }}>
      <Logo />
      <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 28, md: 44 } }}>Who's watching?</Typography>
      {del.error && <Alert severity="warning">{del.error.message}</Alert>}
      <Stack direction="row" flexWrap="wrap" justifyContent="center" gap={3}>
        {profiles?.map((p) => (
          <Box key={p.id} sx={{ position: 'relative' }}>
            <ButtonBase
              onClick={() => { selectProfile(p); navigate('/browse'); }}
              disabled={managing}
              sx={{ flexDirection: 'column', gap: 1.5, borderRadius: 2, p: 1, '&:hover .MuiAvatar-root, &:focus-visible .MuiAvatar-root': { outline: '3px solid', outlineColor: 'primary.main' } }}
            >
              <ProfileAvatar profile={p} size={112} />
              <Typography color="text.secondary">{p.name}{p.is_kids ? ' (Kids)' : ''}</Typography>
            </ButtonBase>
            {managing && (
              <IconButton
                aria-label={`Delete ${p.name}`}
                onClick={() => del.mutate(p.id)}
                sx={{ position: 'absolute', top: 0, right: 0, bgcolor: 'error.main', '&:hover': { bgcolor: 'error.dark' } }}
                size="small"
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        ))}
        {(profiles?.length ?? 0) < 5 && (
          <ButtonBase onClick={() => setCreating(true)} sx={{ flexDirection: 'column', gap: 1.5, borderRadius: 2, p: 1 }}>
            <Box sx={{ width: 112, height: 112, borderRadius: 2, border: '2px dashed', borderColor: 'text.secondary', display: 'grid', placeItems: 'center' }}>
              <AddIcon sx={{ fontSize: 48, color: 'text.secondary' }} />
            </Box>
            <Typography color="text.secondary">Add profile</Typography>
          </ButtonBase>
        )}
      </Stack>
      <Button variant="outlined" color="inherit" onClick={() => setManaging(!managing)}>{managing ? 'Done' : 'Manage profiles'}</Button>
      <CreateProfileDialog open={creating} onClose={() => setCreating(false)} />
    </Box>
  );
}

function CreateProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateProfile();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('amber');
  const [isKids, setIsKids] = useState(false);

  const submit = () =>
    create.mutate({ name, avatar, isKids }, { onSuccess: () => { setName(''); setIsKids(false); create.reset(); onClose(); } });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>New profile</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 1 }}>
          {create.error && <Alert severity="error">{create.error.message}</Alert>}
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 30 }} autoFocus />
          <Stack direction="row" spacing={1}>
            {Object.keys(AVATAR_COLORS).map((c) => (
              <ButtonBase key={c} aria-label={c} onClick={() => setAvatar(c)} sx={{ borderRadius: 2, outline: avatar === c ? '3px solid #fff' : 'none' }}>
                <ProfileAvatar profile={{ name: name || '?', avatar: c, is_kids: false }} size={40} />
              </ButtonBase>
            ))}
          </Stack>
          <FormControlLabel
            control={<Switch checked={isKids} onChange={(e) => setIsKids(e.target.checked)} />}
            label="Kids profile (only family-friendly titles)"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!name.trim() || create.isPending}>Create</Button>
      </DialogActions>
    </Dialog>
  );
}
