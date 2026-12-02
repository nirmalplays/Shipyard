// Profile photos. Members upload a photo (social-media bucket, <user id>/avatar/...); without one, avatars show a solid
// swatch with initials. <Avatar userId=...> looks the photo up from the loaded profile.
import { publicUrl } from './social';
import { useAvatarPath } from './store';

export function useAvatarSource(userId?: string): { uri: string } | undefined {
  const path = useAvatarPath(userId);
  const uri = publicUrl(path);
  return uri ? { uri } : undefined;
}
