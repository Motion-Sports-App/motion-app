'use client';

import { useState, useRef, useEffect } from 'react';
import {
  Building2,
  ChevronDown,
  Menu,
  Moon,
  Sun,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import AccountDropdown from '@/components/AccountDropdown';
import { useTheme } from '@/components/ThemeProvider';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/lib/services/profileService';

export default function Navbar({
  user,
  profile,
  authLoading,
  activeView,
  partnerMode,
  hasActiveCoach,
  onNavigate,
  onCoachesOpen,
  onFindPlayersOpen,
  onProfileOpen,
  onBookingsOpen,
  onForVenuesOpen,
  onForCoachesOpen,
  onApplyToVenueOpen,
  onVenueAdminOpen,
  onMotionAdminOpen,
  onAuthModalOpen,
}: {
  user: any;
  profile?: UserProfile | null;
  authLoading?: boolean;
  activeView?: string;
  partnerMode?: 'venue_form' | 'coach_form' | 'apply_venue';
  hasActiveCoach?: boolean;
  onNavigate: (targetId?: string) => void;
  onCoachesOpen: () => void;
  onFindPlayersOpen: () => void;
  onProfileOpen: () => void;
  onBookingsOpen: () => void;
  onForVenuesOpen: () => void;
  onForCoachesOpen: () => void;
  onApplyToVenueOpen?: () => void;
  onVenueAdminOpen: () => void;
  onMotionAdminOpen: () => void;
  onAuthModalOpen: () => void;
}) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [workMenuOpen, setWorkMenuOpen] = useState(false);
  const workDropdownRef = useRef<HTMLDivElement | null>(null);

  // Prevent logged-out flash on refresh & keep profile avatar synced with live DB row
  const [resolvedUser, setResolvedUser] = useState<any>(user ?? null);
  const [liveProfile, setLiveProfile] = useState<UserProfile | null>(
    profile ?? null
  );
  const [checkingAuth, setCheckingAuth] = useState<boolean>(
    !user?.id && authLoading !== false
  );

  const { theme, toggleTheme, mounted } = useTheme();
  const isDark = mounted && theme === 'dark';

  useEffect(() => {
    if (user !== undefined) {
      setResolvedUser(user);
    }
  }, [user]);

  useEffect(() => {
    if (profile !== undefined) {
      setLiveProfile(profile);
    }
  }, [profile]);

  useEffect(() => {
    let isMounted = true;

    const fetchLatestProfile = async (uid: string) => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .single();
      if (isMounted && data) {
        setLiveProfile((prev) => ({ ...(prev || {}), ...data } as UserProfile));
      }
    };

    if (user?.id) {
      setCheckingAuth(false);
      fetchLatestProfile(user.id);
    } else {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!isMounted) return;
        const sessionUser = session?.user ?? null;
        setResolvedUser(sessionUser);
        setCheckingAuth(false);
        if (sessionUser?.id) {
          fetchLatestProfile(sessionUser.id);
        }
      });
    }

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        workDropdownRef.current &&
        !workDropdownRef.current.contains(e.target as Node)
      ) {
        setWorkMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeUser = resolvedUser;
  const activeProfile =
    profile && liveProfile
      ? ({
          ...liveProfile,
          ...profile,
          avatar_url: profile.avatar_url || liveProfile.avatar_url,
        } as UserProfile)
      : profile || liveProfile;
  const isHydratingAuth = Boolean(authLoading || checkingAuth);

  const isWorkWithMotionActive =
    activeView === 'partner-onboarding' &&
    (partnerMode === 'venue_form' || partnerMode === 'coach_form');

  return (
    <header className="relative z-30 border-b border-black/5 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#16171A] transition-colors">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <button
          className="btn-text-bounce flex items-center gap-2"
          onClick={() => {
            onNavigate();
            setMobileMenu(false);
            setWorkMenuOpen(false);
          }}
          aria-label="Motion home"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]">
            <Zap size={21} fill="currentColor" strokeWidth={2.5} />
          </span>
          <span className="text-2xl font-black tracking-[-.08em] text-[#101310] dark:text-[#F7F8F4]">
            motion<span className="text-[#7b941c] dark:text-[#d8ff3e]">.</span>
          </span>
        </button>

        <nav className="hidden items-center gap-7 text-sm font-semibold text-[#101310] dark:text-[#F7F8F4] md:flex">
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="btn-text-bounce hover:opacity-75 transition"
          >
            Explore courts
          </button>

          <button
            type="button"
            onClick={onCoachesOpen}
            className={`btn-text-bounce transition ${
              activeView === 'coaches'
                ? 'text-[#7b941c] dark:text-[#d8ff3e] font-bold'
                : 'hover:opacity-75'
            }`}
          >
            Get a Coach
          </button>

          <button
            type="button"
            onClick={onFindPlayersOpen}
            className={`btn-text-bounce transition ${
              activeView === 'find-players'
                ? 'text-[#7b941c] dark:text-[#d8ff3e] font-bold'
                : 'hover:opacity-75'
            }`}
          >
            Motion Feed
          </button>

          {/* WORK WITH MOTION DROPDOWN */}
          <div className="relative" ref={workDropdownRef}>
            <button
              type="button"
              onClick={() => setWorkMenuOpen((prev) => !prev)}
              aria-expanded={workMenuOpen}
              className={`btn-text-bounce flex items-center gap-1.5 transition ${
                isWorkWithMotionActive
                  ? 'text-[#7b941c] dark:text-[#d8ff3e] font-bold'
                  : 'hover:opacity-75'
              }`}
            >
              <span>Work with Motion</span>
              <ChevronDown
                size={15}
                className={`transition-transform duration-150 ${
                  workMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {workMenuOpen && (
              <div className="absolute left-0 top-full mt-3 w-64 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-2 shadow-xl animate-modal-panel">
                <button
                  type="button"
                  onClick={() => {
                    setWorkMenuOpen(false);
                    onForVenuesOpen();
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    activeView === 'partner-onboarding' &&
                    partnerMode === 'venue_form'
                      ? 'bg-[#eef7cf] dark:bg-[#d8ff3e]/15'
                      : 'hover:bg-[#f7f8f4] dark:hover:bg-white/5'
                  }`}
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]">
                    <Building2 size={15} />
                  </span>
                  <div>
                    <p className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                      For Venues ↗
                    </p>
                    <p className="mt-0.5 text-[11px] font-normal text-black/55 dark:text-[#F7F8F4]/60">
                      List your courts &amp; manage bookings
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWorkMenuOpen(false);
                    onForCoachesOpen();
                  }}
                  className={`mt-1 flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    activeView === 'partner-onboarding' &&
                    partnerMode === 'coach_form'
                      ? 'bg-[#eef7cf] dark:bg-[#d8ff3e]/15'
                      : 'hover:bg-[#f7f8f4] dark:hover:bg-white/5'
                  }`}
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]">
                    <UserCheck size={15} />
                  </span>
                  <div>
                    <p className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                      For Coaches ↗
                    </p>
                    <p className="mt-0.5 text-[11px] font-normal text-black/55 dark:text-[#F7F8F4]/60">
                      Apply to teach &amp; connect with venues
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
          >
            {isDark ? (
              <Sun size={17} className="text-[#d8ff3e]" />
            ) : (
              <Moon size={17} />
            )}
          </button>

          {isHydratingAuth ? (
            <div
              aria-hidden="true"
              className="h-9 w-9 sm:h-10 sm:w-10 animate-pulse rounded-full border border-black/10 dark:border-white/10 bg-black/10 dark:bg-white/10"
            />
          ) : activeUser ? (
            <AccountDropdown
              user={activeUser}
              profile={activeProfile}
              hasActiveCoach={hasActiveCoach}
              onProfileOpen={onProfileOpen}
              onBookingsOpen={onBookingsOpen}
              onApplyToVenueOpen={onApplyToVenueOpen}
              onVenueAdminOpen={onVenueAdminOpen}
              onMotionAdminOpen={onMotionAdminOpen}
            />
          ) : (
            <button
              onClick={onAuthModalOpen}
              className="rounded-full bg-[#101310] dark:bg-[#F7F8F4] px-3.5 py-1.5 sm:px-5 sm:py-2.5 text-xs font-bold text-white dark:text-[#101310] transition hover:bg-[#30372a] dark:hover:bg-white/85"
            >
              Sign in / Sign up
            </button>
          )}

          <button
            onClick={() => onNavigate('explore')}
            className="hidden sm:flex rounded-full bg-[#d8ff3e] px-5 py-2.5 text-sm font-bold text-[#101310] transition hover:bg-[#c9f02e]"
          >
            Find a court
          </button>

          <button
            className="btn-text-bounce md:hidden ml-1 p-1 text-[#101310] dark:text-[#F7F8F4]"
            onClick={() => setMobileMenu(!mobileMenu)}
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* MOBILE DRAWER */}
      {mobileMenu && (
        <>
          <div
            className="fixed inset-0 z-40 bg-transparent md:hidden"
            onClick={() => setMobileMenu(false)}
          />

          <div className="absolute top-full left-0 right-0 z-50 border-b border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#16171A] px-6 py-5 md:hidden shadow-xl animate-modal-panel space-y-3">
            <button
              className="btn-text-bounce block w-full text-left py-2 text-sm font-bold text-[#101310] dark:text-[#F7F8F4] hover:opacity-75 transition"
              onClick={() => {
                onNavigate('explore');
                setMobileMenu(false);
              }}
            >
              Explore courts
            </button>
            <button
              className={`btn-text-bounce block w-full text-left py-2 text-sm font-bold transition ${
                activeView === 'coaches'
                  ? 'text-[#7b941c] dark:text-[#d8ff3e]'
                  : 'text-[#101310] dark:text-[#F7F8F4] hover:opacity-75'
              }`}
              onClick={() => {
                onCoachesOpen();
                setMobileMenu(false);
              }}
            >
              Get a Coach
            </button>
            <button
              className={`btn-text-bounce block w-full text-left py-2 text-sm font-bold transition ${
                activeView === 'find-players'
                  ? 'text-[#7b941c] dark:text-[#d8ff3e]'
                  : 'text-[#101310] dark:text-[#F7F8F4] hover:opacity-75'
              }`}
              onClick={() => {
                onFindPlayersOpen();
                setMobileMenu(false);
              }}
            >
              Motion Feed
            </button>

            <div className="border-t border-black/10 dark:border-white/10 pt-2.5 space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                Work with Motion
              </p>
              <button
                className="btn-text-bounce flex w-full items-center gap-2.5 py-2 text-left text-sm font-bold text-[#101310] dark:text-[#F7F8F4] hover:opacity-75 transition"
                onClick={() => {
                  onForVenuesOpen();
                  setMobileMenu(false);
                }}
              >
                <Building2 size={15} className="text-[#81971d] dark:text-[#d8ff3e]" />
                For Venues ↗
              </button>
              <button
                className="btn-text-bounce flex w-full items-center gap-2.5 py-2 text-left text-sm font-bold text-[#101310] dark:text-[#F7F8F4] hover:opacity-75 transition"
                onClick={() => {
                  onForCoachesOpen();
                  setMobileMenu(false);
                }}
              >
                <UserCheck size={15} className="text-[#81971d] dark:text-[#d8ff3e]" />
                For Coaches ↗
              </button>
            </div>

            {!isHydratingAuth && !activeUser && (
              <div className="border-t border-black/10 dark:border-white/10 pt-3">
                <button
                  onClick={() => {
                    onAuthModalOpen();
                    setMobileMenu(false);
                  }}
                  className="w-full rounded-full bg-[#101310] dark:bg-[#d8ff3e] py-3 text-center text-xs font-extrabold text-white dark:text-[#101310]"
                >
                  Sign In / Sign Up
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </header>
  );
}