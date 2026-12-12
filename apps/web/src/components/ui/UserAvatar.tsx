import { useEffect, useState } from 'react';
import { api } from '../../services/api';

const signedUrlCache = new Map<string, string>();

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  className?: string;
  alt?: string;
}

/** Displays a profile picture (direct URL or signed storage path) with initials fallback. */
export default function UserAvatar({ name, avatarUrl, className = 'avatar', alt = '' }: UserAvatarProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (!avatarUrl) return null;
    if (avatarUrl.startsWith('http')) return avatarUrl;
    return signedUrlCache.get(avatarUrl) ?? null;
  });

  useEffect(() => {
    if (!avatarUrl) {
      setResolvedUrl(null);
      return;
    }
    if (avatarUrl.startsWith('http')) {
      setResolvedUrl(avatarUrl);
      return;
    }
    const cached = signedUrlCache.get(avatarUrl);
    if (cached) {
      setResolvedUrl(cached);
      return;
    }
    let cancelled = false;
    void api.get<{ signedUrl: string }>('/api/profile/avatar-url', { path: avatarUrl })
      .then((res) => {
        signedUrlCache.set(avatarUrl, res.signedUrl);
        if (!cancelled) setResolvedUrl(res.signedUrl);
      })
      .catch(() => {
        if (!cancelled) setResolvedUrl(null);
      });
    return () => { cancelled = true; };
  }, [avatarUrl]);

  const initials = (name ?? 'AO')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'AO';

  if (resolvedUrl) {
    return <img src={resolvedUrl} alt={alt} className={className} />;
  }
  return <span className={`${className} avatar-initials`}>{initials}</span>;
}
