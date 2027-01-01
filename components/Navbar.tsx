'use client';

import { useState, useRef, useEffect } from 'react';
import {
  Building2,
  ChevronDown,
  Menu,
  MessageCircle,
  Moon,
  Sun,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import AccountDropdown from '@/components/AccountDropdown';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import FriendsDrawer from '@/components/FriendsDrawer';
import MobileBottomNav from '@/components/MobileBottomNav';
import { useTheme } from '@/components/ThemeProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { supabase } from '@/lib/supabase';
import { messageService } from '@/lib/services/messageService';
import { PROFILE_COLUMNS, type UserProfile } from '@/lib/services/profileService';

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
  onOpenFriendProfile,
  onMessagesOpen,
  onBookingsOpen,
  onForVenuesOpen,
  onForCoachesOpen,
  onApplyToVenueOpen,
  onVenueAdminOpen,
  onMotionAdminOpen,
  onSetPasswordOpen,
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
  onOpenFriendProfile?: (userId: string) => void;
  onMessagesOpen: () => void;
  onBookingsOpen: () => void;
  onForVenuesOpen: () => void;
  onForCoachesOpen: () => void;
  onApplyToVenueOpen?: () => void;
  onVenueAdminOpen: () => void;
  onMotionAdminOpen: () => void;
  onSetPasswordOpen: () => void;
  onAuthModalOpen: () => void;
}) {
  const { t } = useLanguage();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [workMenuOpen, setWorkMenuOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const workDropdownRef = useRef<HTMLDivElement | null>(null);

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
        .select(PROFILE_COLUMNS)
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

  // Unread messages badge, kept live
  useEffect(() => {
    const uid = resolvedUser?.id;
    setUnreadCount(0);
    if (!uid) return;
    let cancelled = false;
    const refresh = () =>
      messageService
        .getUnreadCount(uid)
        .then((count) => !cancelled && setUnreadCount(count))
        .catch((err) => console.error('Unread count error:', err));
    refresh();
    const unsubscribe = messageService.subscribe(refresh);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [resolvedUser?.id]);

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
    <header className="relative z-30 border-b border-black/10 dark:border-white/10 bg-white dark:bg-[#0B0B0C] transition-colors">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 lg:px-8">
        {/* Brand Logo (Reddish-Orange Badge + Crisp Black/White Wordmark) */}
        <button
          className="btn-text-bounce flex items-center gap-2.5"
          onClick={() => {
            onNavigate();
            setMobileMenu(false);
            setWorkMenuOpen(false);
          }}
          aria-label={t('Motion home')}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FF5A36] text-white shadow-sm shadow-[#FF5A36]/30">
            <Zap size={17} fill="currentColor" strokeWidth={2.5} />
          </span>
          <span
            lang="en"
            className="text-[22px] font-black tracking-[-.06em] text-[#0B0B0C] dark:text-white"
          >
            motion<span className="text-[#FF5A36]">.</span>
          </span>
        </button>

        {/* Center Nav Links */}
        <nav className="hidden items-center gap-4 whitespace-nowrap text-[13px] font-semibold text-[#0B0B0C]/80 dark:text-white/80 lg:flex xl:gap-7">
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="btn-text-bounce hover:text-[#FF5A36] transition"
          >
            {t('Explore Courts')}
          </button>

          <button
            type="button"
            onClick={onCoachesOpen}
            className={`btn-text-bounce transition ${
              activeView === 'coaches'
                ? 'text-[#FF5A36] font-bold'
                : 'hover:text-[#FF5A36]'
            }`}
          >
            {t('Find Coaches')}
          </button>

          <button
            type="button"
            onClick={onFindPlayersOpen}
            className={`btn-text-bounce transition ${
              activeView === 'find-players'
                ? 'text-[#FF5A36] font-bold'
                : 'hover:text-[#FF5A36]'
            }`}
          >
            {t('Motion Feed')}
          </button>

          {/* WORK WITH MOTION DROPDOWN */}
          <div className="relative" ref={workDropdownRef}>
            <button
              type="button"
              onClick={() => setWorkMenuOpen((prev) => !prev)}
              aria-expanded={workMenuOpen}
              className={`btn-text-bounce flex items-center gap-1 transition ${
                isWorkWithMotionActive
                  ? 'text-[#FF5A36] font-bold'
                  : 'hover:text-[#FF5A36]'
              }`}
            >
              <span>{t('Work with Motion')}</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-150 ${
                  workMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {workMenuOpen && (
              <div className="absolute left-0 top-full mt-3 w-64 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-2 shadow-xl animate-modal-panel">
                <button
                  type="button"
                  onClick={() => {
                    setWorkMenuOpen(false);
                    onForVenuesOpen();
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    activeView === 'partner-onboarding' &&
                    partnerMode === 'venue_form'
                      ? 'bg-[#FFF2EF] dark:bg-[#FF5A36]/15'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#0B0B0C] dark:bg-[#FF5A36] text-[#FF5A36] dark:text-white">
                    <Building2 size={15} />
                  </span>
                  <div>
                    <p className="text-xs font-black text-[#0B0B0C] dark:text-white">
                      {t('For Venues')} ↗
                    </p>
                    <p className="mt-0.5 text-[11px] font-normal text-black/55 dark:text-white/60">
                      {t('List your courts & manage bookings')}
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
                      ? 'bg-[#FFF2EF] dark:bg-[#FF5A36]/15'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#0B0B0C] dark:bg-[#FF5A36] text-[#FF5A36] dark:text-white">
                    <UserCheck size={15} />
                  </span>
                  <div>
                    <p className="text-xs font-black text-[#0B0B0C] dark:text-white">
                      {t('For Coaches')} ↗
                    </p>
                    <p className="mt-0.5 text-[11px] font-normal text-black/55 dark:text-white/60">
                      {t('Apply to teach & connect with venues')}
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions: Messages → Friends List → Account Dropdown → Theme Toggle → Language Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Phones have no room for this icon; Messages is in the menu there */}
          {!isHydratingAuth && activeUser && (
            <button
              type="button"
              onClick={onMessagesOpen}
              aria-label={t('Messages')}
              title={t('Messages')}
              className={`relative hidden h-9 w-9 place-items-center rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] transition hover:bg-black/5 dark:hover:bg-white/10 sm:grid ${
                activeView === 'messages' ? 'text-[#FF5A36]' : 'text-[#0B0B0C] dark:text-white'
              }`}
            >
              <MessageCircle size={16} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-[16px] place-items-center rounded-full bg-[#FF5A36] px-1 text-[9px] font-black text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          )}

          {!isHydratingAuth && activeUser && (
            <button
              type="button"
              onClick={() => {
                setMobileMenu(false);
                setFriendsOpen(true);
              }}
              aria-label={t('Friends')}
              title={t('Friends')}
              className="relative grid h-9 w-9 place-items-center rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Users size={16} />
            </button>
          )}

          {isHydratingAuth ? (
            <div
              aria-hidden="true"
              className="h-9 w-9 animate-pulse rounded-full border border-black/10 dark:border-white/10 bg-black/10 dark:bg-white/10"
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
              onSetPasswordOpen={onSetPasswordOpen}
            />
          ) : (
            <button
              onClick={onAuthModalOpen}
              className="rounded-full border border-black/20 dark:border-white/25 bg-white dark:bg-transparent whitespace-nowrap px-3.5 sm:px-4 py-2 text-xs font-bold text-[#0B0B0C] dark:text-white transition hover:border-black dark:hover:border-white hover:bg-black/[0.03] dark:hover:bg-white/10"
            >
              <span className="sm:hidden">{t('Sign In')}</span>
              <span className="hidden sm:inline">{t('Sign In / Register')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDark ? t('Switch to light mode') : t('Switch to dark mode')
            }
            title={
              isDark ? t('Switch to light mode') : t('Switch to dark mode')
            }
            className="grid h-9 w-9 place-items-center rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10"
          >
            {isDark ? (
              <Sun size={16} className="text-[#FF5A36]" />
            ) : (
              <Moon size={16} />
            )}
          </button>

          <LanguageSwitcher onOpen={() => setMobileMenu(false)} />

          <button
            className="btn-text-bounce relative lg:hidden ml-1 p-1 text-[#0B0B0C] dark:text-white"
            onClick={() => setMobileMenu(!mobileMenu)}
            aria-label={t('Toggle menu')}
          >
            {mobileMenu ? <X size={24} /> : <Menu size={24} />}
            {!mobileMenu && unreadCount > 0 && (
              <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-[#FF5A36] sm:hidden" />
            )}
          </button>
        </div>
      </div>

      {/* MOBILE DRAWER */}
      {mobileMenu && (
        <>
          <div
            className="fixed inset-0 z-40 bg-transparent lg:hidden"
            onClick={() => setMobileMenu(false)}
          />

          <div className="absolute top-full left-0 right-0 z-50 border-b border-black/10 dark:border-white/10 bg-white dark:bg-[#0B0B0C] px-6 py-5 lg:hidden shadow-xl animate-modal-panel space-y-3">
            <button
              className="btn-text-bounce block w-full text-left py-2 text-sm font-bold text-[#0B0B0C] dark:text-white hover:text-[#FF5A36] transition"
              onClick={() => {
                onNavigate('explore');
                setMobileMenu(false);
              }}
            >
              {t('Explore Courts')}
            </button>
            <button
              className={`btn-text-bounce block w-full text-left py-2 text-sm font-bold transition ${
                activeView === 'coaches'
                  ? 'text-[#FF5A36]'
                  : 'text-[#0B0B0C] dark:text-white hover:text-[#FF5A36]'
              }`}
              onClick={() => {
                onCoachesOpen();
                setMobileMenu(false);
              }}
            >
              {t('Find Coaches')}
            </button>
            <button
              className={`btn-text-bounce block w-full text-left py-2 text-sm font-bold transition ${
                activeView === 'find-players'
                  ? 'text-[#FF5A36]'
                  : 'text-[#0B0B0C] dark:text-white hover:text-[#FF5A36]'
              }`}
              onClick={() => {
                onFindPlayersOpen();
                setMobileMenu(false);
              }}
            >
              {t('Motion Feed')}
            </button>
            {!isHydratingAuth && activeUser && (
              <button
                className={`btn-text-bounce flex w-full items-center gap-2 text-left py-2 text-sm font-bold transition ${
                  activeView === 'messages'
                    ? 'text-[#FF5A36]'
                    : 'text-[#0B0B0C] dark:text-white hover:text-[#FF5A36]'
                }`}
                onClick={() => {
                  onMessagesOpen();
                  setMobileMenu(false);
                }}
              >
                {t('Messages')}
                {unreadCount > 0 && (
                  <span className="grid h-4 min-w-[16px] place-items-center rounded-full bg-[#FF5A36] px-1 text-[9px] font-black text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            <div className="border-t border-black/10 dark:border-white/10 pt-2.5 space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-white/50">
                {t('Work with Motion')}
              </p>
              <button
                className="btn-text-bounce flex w-full items-center gap-2.5 py-2 text-left text-sm font-bold text-[#0B0B0C] dark:text-white hover:text-[#FF5A36] transition"
                onClick={() => {
                  onForVenuesOpen();
                  setMobileMenu(false);
                }}
              >
                <Building2 size={15} className="text-[#FF5A36]" />
                {t('For Venues')} ↗
              </button>
              <button
                className="btn-text-bounce flex w-full items-center gap-2.5 py-2 text-left text-sm font-bold text-[#0B0B0C] dark:text-white hover:text-[#FF5A36] transition"
                onClick={() => {
                  onForCoachesOpen();
                  setMobileMenu(false);
                }}
              >
                <UserCheck size={15} className="text-[#FF5A36]" />
                {t('For Coaches')} ↗
              </button>
            </div>

            {!isHydratingAuth && !activeUser && (
              <div className="border-t border-black/10 dark:border-white/10 pt-3 flex flex-col gap-2">
                <button
                  onClick={() => {
                    onAuthModalOpen();
                    setMobileMenu(false);
                  }}
                  className="w-full rounded-full border border-black/20 dark:border-white/20 py-2.5 text-center text-xs font-extrabold text-[#0B0B0C] dark:text-white"
                >
                  {t('Sign In / Register')}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Messages and Profile need an account, so signed-out taps open sign in */}
      <MobileBottomNav
        activeView={activeView}
        unreadCount={unreadCount}
        onExploreOpen={() => onNavigate('explore')}
        onCoachesOpen={onCoachesOpen}
        onFeedOpen={onFindPlayersOpen}
        onMessagesOpen={isHydratingAuth || activeUser ? onMessagesOpen : onAuthModalOpen}
        onProfileOpen={isHydratingAuth || activeUser ? onProfileOpen : onAuthModalOpen}
      />

      {/* FRIENDS SLIDE-OVER DRAWER */}
      <FriendsDrawer
        isOpen={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        userId={activeUser?.id}
        onOpenProfile={onOpenFriendProfile}
        onFindPlayers={onFindPlayersOpen}
      />
    </header>
  );
}