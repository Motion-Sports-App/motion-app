'use client';

import {
  GraduationCap,
  MapPin,
  MessageCircle,
  Newspaper,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

/**
 * Floating icon bar for phones and narrow windows. It shows at the same widths
 * as the navbar's hamburger menu (below `lg`) and stays put while scrolling.
 */
export default function MobileBottomNav({
  activeView,
  unreadCount,
  onExploreOpen,
  onCoachesOpen,
  onFeedOpen,
  onMessagesOpen,
  onProfileOpen,
}: {
  activeView?: string;
  unreadCount: number;
  onExploreOpen: () => void;
  onCoachesOpen: () => void;
  onFeedOpen: () => void;
  onMessagesOpen: () => void;
  onProfileOpen: () => void;
}) {
  const { t } = useLanguage();

  const items: {
    view: string;
    label: string;
    Icon: LucideIcon;
    onClick: () => void;
    badge?: number;
  }[] = [
    { view: 'home', label: t('Explore Courts'), Icon: MapPin, onClick: onExploreOpen },
    { view: 'coaches', label: t('Find Coaches'), Icon: GraduationCap, onClick: onCoachesOpen },
    { view: 'find-players', label: t('Motion Feed'), Icon: Newspaper, onClick: onFeedOpen },
    {
      view: 'messages',
      label: t('Messages'),
      Icon: MessageCircle,
      onClick: onMessagesOpen,
      badge: unreadCount,
    },
    { view: 'profile', label: t('Profile'), Icon: UserRound, onClick: onProfileOpen },
  ];

  return (
    <nav
      aria-label={t('Main navigation')}
      className="pointer-events-none fixed inset-x-0 bottom-8 z-30 flex justify-center px-4 lg:hidden"
    >
      <div className="pointer-events-auto flex w-full max-w-sm items-center justify-between rounded-full [@media(hover:hover)]:w-auto [@media(hover:hover)]:max-w-full border border-black/10 bg-white/95 p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur-md dark:border-white/15 dark:bg-[#141416]/95">
        {items.map(({ view, label, Icon, onClick, badge = 0 }) => {
          const active = activeView === view;
          return (
            <button
              key={view}
              type="button"
              onClick={onClick}
              aria-label={badge > 0 ? `${label} (${badge})` : label}
              aria-current={active ? 'page' : undefined}
              className={`group flex h-12 items-center rounded-full px-4 sm:px-5 ${
                active
                  ? 'bg-[#FFF2EF] text-[#FF5A36] dark:bg-[#FF5A36]/15'
                  : 'text-black/60 hover:text-[#FF5A36] dark:text-white/65'
              }`}
            >
              <span className="relative">
                <Icon size={23} strokeWidth={active ? 2.5 : 2} />
                {badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-[#FF5A36] px-1 text-[9px] font-black text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              {/* The name slides out on hover or keyboard focus */}
              <span
                aria-hidden="true"
                className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-out group-focus-visible:grid-cols-[1fr] [@media(hover:hover)]:group-hover:grid-cols-[1fr]"
              >
                <span className="min-w-0 overflow-hidden whitespace-nowrap text-sm font-bold">
                  <span className="pl-2.5">{label}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
