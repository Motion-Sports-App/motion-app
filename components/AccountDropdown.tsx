'use client';

import { useState, useEffect } from 'react';
import {
  User,
  Calendar,
  LayoutDashboard,
  Building2,
  ShieldCheck,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { supabase } from '@/lib/supabase';
import { partnerService } from '@/lib/services/partnerService';
import DefaultAvatar from '@/components/DefaultAvatar';
import type { UserProfile } from '@/lib/services/profileService';

const SUPER_ADMINS = [
  'darylhsu45@gmail.com',
  'mingtan0403@gmail.com',
  'motionsportsapp@gmail.com',
  'kvorakijkamjorn@gmail.com',
];

export default function AccountDropdown({
  user,
  profile,
  hasActiveCoach: hasActiveCoachProp,
  onProfileOpen,
  onBookingsOpen,
  onApplyToVenueOpen,
  onVenueAdminOpen,
  onMotionAdminOpen,
  onSetPasswordOpen,
}: {
  user: any;
  profile?: UserProfile | null;
  hasActiveCoach?: boolean;
  onProfileOpen: () => void;
  onBookingsOpen: () => void;
  onApplyToVenueOpen?: () => void;
  onVenueAdminOpen: () => void;
  onMotionAdminOpen: () => void;
  onSetPasswordOpen: () => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [hasActiveVenue, setHasActiveVenue] = useState(false);
  const [hasActiveCoach, setHasActiveCoach] = useState(Boolean(hasActiveCoachProp));
  const [dbAvatarUrl, setDbAvatarUrl] = useState<string>('');
  const [dbDisplayName, setDbDisplayName] = useState<string>('');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setHasActiveCoach(Boolean(hasActiveCoachProp));
  }, [hasActiveCoachProp]);

  const isSuperAdmin = Boolean(
    user?.email && SUPER_ADMINS.includes(user.email.toLowerCase())
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const syncProfileAndRoles = async () => {
      const [{ venueStatus, coachStatus }, venues, profileRes] =
        await Promise.all([
          partnerService.getUserApplicationStatuses(user.id),
          partnerService.getAllVenues(),
          supabase
            .from('profiles')
            .select('avatar_url, display_name, full_name')
            .eq('id', user.id)
            .maybeSingle(),
        ]);

      if (!active) return;

      if (profileRes.data) {
        setDbAvatarUrl(profileRes.data.avatar_url || '');
        setDbDisplayName(
          profileRes.data.display_name || profileRes.data.full_name || ''
        );
      }

      const ownsVenue =
        venueStatus === 'approved' ||
        venues.some((v: any) => v.user_id === user.id || v.owner_id === user.id);

      setHasActiveVenue(ownsVenue);
      if (coachStatus === 'approved') {
        setHasActiveCoach(true);
      }
    };

    syncProfileAndRoles();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const resolvedAvatarUrl =
    profile?.avatar_url ||
    dbAvatarUrl ||
    user?.user_metadata?.avatar_url ||
    '';

  useEffect(() => {
    setImgError(false);
  }, [resolvedAvatarUrl]);

  const displayName =
    profile?.display_name ||
    dbDisplayName ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    t('Player');

  return (
    <div className="relative">
      {/* Avatar-only trigger button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('Account menu')}
        className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-0.5 transition hover:ring-2 hover:ring-[#81971d]/40 dark:hover:ring-[#d8ff3e]/40"
      >
        <div className="h-full w-full overflow-hidden rounded-full bg-[#9E9E9E]">
          {resolvedAvatarUrl && !imgError ? (
            <img
              src={resolvedAvatarUrl}
              alt={displayName}
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <DefaultAvatar />
          )}
        </div>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-2 shadow-xl">
            <div className="border-b border-black/5 dark:border-white/10 px-3 py-2.5">
              <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                {user?.email}
              </p>
            </div>

            <div className="py-1.5 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onProfileOpen();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <User size={15} /> {t('Profile')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onBookingsOpen();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Calendar size={15} /> {t('My Bookings')}
              </button>

              {/* Dashboard (shown for certified coaches, venue owners, or Motion HQ admins) */}
              {(hasActiveVenue || hasActiveCoach || isSuperAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onVenueAdminOpen();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <LayoutDashboard size={15} /> {t('Dashboard')}
                </button>
              )}

              {/* Apply to a Venue (shown for certified coaches) */}
              {hasActiveCoach && onApplyToVenueOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onApplyToVenueOpen();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Building2 size={15} /> {t('Apply to a Venue')}
                </button>
              )}

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onMotionAdminOpen();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-black text-[#5d7112] dark:text-[#d8ff3e] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <ShieldCheck size={15} /> {t('Motion HQ Control Center')}
                </button>
              )}
            </div>

            <div className="border-t border-black/5 dark:border-white/10 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSetPasswordOpen();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <KeyRound size={15} /> {t('Set or change password')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await supabase.auth.signOut();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
              >
                <LogOut size={15} /> {t('Sign Out')}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}