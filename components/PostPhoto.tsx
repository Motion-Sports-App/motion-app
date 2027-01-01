'use client';

import { useEffect, useState } from 'react';
import { socialService } from '@/lib/services/socialService';

/**
 * A post's photo. Older photos are stored inside the post itself and are large,
 * so they load here on their own instead of holding up the page.
 */
export default function PostPhoto({
  post,
  alt,
  className = '',
}: {
  post: { id: string; image_url?: string | null; has_inline_photo?: boolean };
  alt: string;
  className?: string;
}) {
  const [inlineSrc, setInlineSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const needsLoading = !post.image_url && Boolean(post.has_inline_photo);

  useEffect(() => {
    if (!needsLoading) return;
    let cancelled = false;
    socialService
      .getInlinePhoto(post.id)
      .then((src) => !cancelled && setInlineSrc(src))
      .catch((err) => {
        console.error('Post photo error:', err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [needsLoading, post.id]);

  const src = post.image_url || inlineSrc;
  if (src) return <img src={src} alt={alt} loading="lazy" className={className} />;
  if (failed) return null;
  return (
    <div
      aria-hidden="true"
      className={`min-h-[12rem] animate-pulse bg-black/10 dark:bg-white/10 ${className}`}
    />
  );
}
