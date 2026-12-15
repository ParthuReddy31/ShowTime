import { Avatar } from '@mui/material';
import ChildCareIcon from '@mui/icons-material/ChildCare';
import { AVATAR_COLORS } from '../theme';
import type { Profile } from '../api/types';

export default function ProfileAvatar({ profile, size = 36 }: { profile: Pick<Profile, 'name' | 'avatar' | 'is_kids'>; size?: number }) {
  return (
    <Avatar
      variant="rounded"
      sx={{ width: size, height: size, bgcolor: AVATAR_COLORS[profile.avatar] ?? AVATAR_COLORS.teal, fontSize: size * 0.42, fontWeight: 800 }}
    >
      {profile.is_kids ? <ChildCareIcon sx={{ fontSize: size * 0.55 }} /> : profile.name.charAt(0).toUpperCase()}
    </Avatar>
  );
}
