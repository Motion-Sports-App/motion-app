'use client';

import DefaultAvatar from '@/components/DefaultAvatar';
import { useLanguage } from '@/components/LanguageProvider';
import type { PublicProfile } from '@/lib/services/socialService';

/** A clickable avatar and name. The second line defaults to the player's sport. */
export default function PlayerRow({
  profile,
  subtitle,
  onClick,
  className = '',
  children,
}: {
  profile: PublicProfile;
  subtitle?: string;
  onClick: () => void;
  className?: string;
  /** Shown at the right end, as part of the same button. */
  children?: React.ReactNode;
}) {
  const { tData } = useLanguage();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-w-0 flex-1 items-center gap-3 text-left ${className}`}
    >
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
        {profile.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <DefaultAvatar />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-black text-[#0B0B0C] dark:text-white">
          {profile.display_name}
        </p>
        <p className="truncate text-[11px] text-black/50 dark:text-white/55">
          {subtitle ?? tData(profile.sports[0]?.sport || 'Motion Player')}
        </p>
      </div>
      {children}
    </button>
  );
}
