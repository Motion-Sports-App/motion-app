'use client';

import { useState, useEffect } from 'react';
import {
  User,
  Calendar,
  LayoutDashboard,
  Building2,
  ShieldCheck,
  LogOut,
  ChevronDown,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { partnerService } from '@/lib/services/partnerService';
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
}: {
  user: any;
  profile?: UserProfile | null;
  hasActiveCoach?: boolean;
  onProfileOpen: () => void;
  onBookingsOpen: () => void;
  onApplyToVenueOpen?: () => void;
  onVenueAdminOpen: () => void;
  onMotionAdminOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [hasActiveVenue, setHasActiveVenue] = useState(false);
  const [hasActiveCoach, setHasActiveCoach] = useState(Boolean(hasActiveCoachProp));

  useEffect(() => {
    setHasActiveCoach(Boolean(hasActiveCoachProp));
  }, [hasActiveCoachProp]);

  const isSuperAdmin = Boolean(
    user?.email && SUPER_ADMINS.includes(user.email.toLowerCase())
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const checkRoles = async () => {
      const [{ venueStatus, coachStatus }, venues] = await Promise.all([
        partnerService.getUserApplicationStatuses(user.id),
        partnerService.getAllVenues(),
      ]);

      if (!active) return;
      const ownsVenue =
        venueStatus === 'approved' ||
        venues.some((v: any) => v.user_id === user.id || v.owner_id === user.id);

      setHasActiveVenue(ownsVenue);
      if (coachStatus === 'approved') {
        setHasActiveCoach(true);
      }
    };

    checkRoles();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const displayName =
    profile?.display_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Player';

  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-full border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] py-1 pl-1.5 pr-3 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
      >
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={displayName}
            className="h-7 w-7 rounded-full object-cover"
          />
        ) : (
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[11px] font-black text-[#d8ff3e] dark:text-[#101310]">
            {initials}
          </span>
        )}
        <span className="hidden max-w-[110px] truncate sm:inline">
          {displayName}
        </span>
        <ChevronDown size={14} className="opacity-60" />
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
                <User size={15} /> Profile
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onBookingsOpen();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Calendar size={15} /> My Bookings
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
                  <LayoutDashboard size={15} /> Dashboard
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
                  <Building2 size={15} /> Apply to a Venue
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
                  <ShieldCheck size={15} /> Motion HQ Control Center
                </button>
              )}
            </div>

            <div className="border-t border-black/5 dark:border-white/10 pt-1.5">
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await supabase.auth.signOut();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
              >
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}