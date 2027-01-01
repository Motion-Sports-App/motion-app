'use client';

import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import PlayerActionsMenu from '@/components/PlayerActionsMenu';
import PostPhoto from '@/components/PostPhoto';
import FollowListModal, { type FollowListKind } from '@/components/FollowListModal';
import DefaultAvatar from '@/components/DefaultAvatar';
import { useLanguage } from '@/components/LanguageProvider';
import {
  socialService,
  type FollowSummary,
  type PlayerPost,
  type PublicProfile,
} from '@/lib/services/socialService';
import { moderationService, type BlockState } from '@/lib/services/moderationService';

/** Another player's public profile. The only place a user can be followed from. */
export default function PlayerProfileView({
  playerId,
  currentUserId,
  onBack,
  onOpenProfile,
  onMessage,
}: {
  playerId: string;
  currentUserId: string;
  onBack: () => void;
  onOpenProfile: (id: string) => void;
  onMessage: () => void;
}) {
  const { t, tData, tDate, tError } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [player, setPlayer] = useState<PublicProfile | null>(null);
  const [isCoach, setIsCoach] = useState(false);
  const [posts, setPosts] = useState<PlayerPost[]>([]);
  const [postCount, setPostCount] = useState(0);
  const [follow, setFollow] = useState<FollowSummary | null>(null);
  const [openList, setOpenList] = useState<FollowListKind | null>(null);
  const [blockState, setBlockState] = useState<BlockState>('none');
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const isSelf = playerId === currentUserId;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    // Kept separate so the profile still shows if follow data can't be loaded
    socialService
      .getFollowSummary(playerId, currentUserId)
      .then((summary) => !cancelled && setFollow(summary))
      .catch((err) => !cancelled && setError(err));

    // Wait for both, so a blocked player's profile never flashes up first
    Promise.all([socialService.getPlayer(playerId), moderationService.getBlocks()])
      .then(([result, blocks]) => {
        if (cancelled) return;
        setBlockState(blocks.get(playerId) ?? 'none');
        setPlayer(result.profile);
        setIsCoach(result.isCoach);
        setPosts(result.posts);
        setPostCount(result.postCount);
      })
      .catch((err) => !cancelled && setError(err))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [playerId, currentUserId, reloadKey]);

  const handleToggleFollow = async () => {
    if (!follow || saving) return;
    const next = !follow.isFollowing;
    setSaving(true);
    setError(null);
    try {
      if (next) await socialService.follow(currentUserId, playerId);
      else await socialService.unfollow(currentUserId, playerId);
      setFollow({
        ...follow,
        isFollowing: next,
        followers: Math.max(0, follow.followers + (next ? 1 : -1)),
      });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const card =
    'rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] shadow-sm';

  const details = player
    ? [
        [t('Dominant Hand'), tData(player.handedness)],
        [t('Preferred Format'), tData(player.preferred_format)],
        [t('Gear I Use'), player.gear.join(', ')],
      ].filter(([, value]) => value)
    : [];

  return (
    <section className="mx-auto min-h-[85vh] max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1 text-xs font-black text-black/60 transition hover:text-[#101310] dark:text-[#F7F8F4]/65 dark:hover:text-white"
      >
        <ChevronLeft size={16} /> {t('Motion Feed')}
      </button>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 size={26} className="animate-spin text-[#81971d] dark:text-[#d8ff3e]" />
        </div>
      ) : !player || blockState === 'by-them' ? (
        <div className={`${card} p-10 text-center text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60`}>
          {error ? tError(error) : t('This player could not be found.')}
        </div>
      ) : (
        <>
          <div className={`${card} relative p-6 sm:p-8`}>
            {!isSelf && (
              <div className="absolute right-3 top-3">
                <PlayerActionsMenu
                  currentUserId={currentUserId}
                  playerId={playerId}
                  playerName={player.display_name}
                  isBlocked={blockState === 'by-me'}
                  onBlockChange={() => setReloadKey((key) => key + 1)}
                />
              </div>
            )}
            <div className="flex items-center gap-5 sm:gap-8">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-black/10 bg-[#9E9E9E] dark:border-white/10 sm:h-28 sm:w-28">
                {player.avatar_url ? (
                  <img
                    src={player.avatar_url}
                    alt={player.display_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <DefaultAvatar />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h1 className="truncate pr-6 text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4] sm:text-2xl">
                  {player.display_name}
                </h1>

                <div className="mt-2 flex flex-wrap gap-x-2">
                  {(
                    [
                      { label: t('Posts'), value: postCount },
                      { label: t('Followers'), value: follow?.followers, list: 'followers' },
                      { label: t('Following'), value: follow?.following, list: 'following' },
                    ] as { label: string; value?: number; list?: FollowListKind }[]
                  ).map(({ label, value, list }) => {
                    const stat = (
                      <>
                        <span className="block text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                          {value ?? '–'}
                        </span>
                        <span className="block text-[11px] font-semibold text-black/55 dark:text-[#F7F8F4]/60">
                          {label}
                        </span>
                      </>
                    );
                    return list ? (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setOpenList(list)}
                        disabled={!follow}
                        className="rounded-xl px-2 py-1 text-left transition enabled:hover:bg-black/5 dark:enabled:hover:bg-white/10"
                      >
                        {stat}
                      </button>
                    ) : (
                      <div key={label} className="py-1 pr-2">
                        {stat}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/65">
              {player.full_name && player.full_name !== player.display_name && (
                <span className="text-[#101310] dark:text-[#F7F8F4]">{player.full_name}</span>
              )}
              {isCoach && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#d8ff3e] px-2.5 py-1 text-[10px] font-black text-[#101310]">
                  <Trophy size={11} /> {t('Certified Coach')}
                </span>
              )}
              {player.home_area && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} /> {tData(player.home_area)}
                </span>
              )}
              {!isSelf && follow?.followsYou && (
                <span className="rounded-full bg-black/5 px-2.5 py-1 text-[10px] dark:bg-white/10">
                  {t('Follows you')}
                </span>
              )}
            </div>

            {player.bio && (
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#101310] dark:text-[#F7F8F4]/90">
                {player.bio}
              </p>
            )}

            {blockState === 'by-me' && (
              <p className="mt-5 text-sm font-bold text-black/60 dark:text-[#F7F8F4]/65">
                {t('You blocked this player.')}
              </p>
            )}

            {!isSelf && blockState === 'none' && (
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={!follow || saving}
                  aria-pressed={Boolean(follow?.isFollowing)}
                  title={follow?.isFollowing ? t('Unfollow') : undefined}
                  className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-black transition disabled:opacity-50 sm:flex-none sm:px-8 ${
                    follow?.isFollowing
                      ? 'border border-black/15 bg-[#f7f8f4] text-[#101310] hover:bg-black/5 dark:border-white/15 dark:bg-[#0B0B0C] dark:text-[#F7F8F4] dark:hover:bg-white/10'
                      : 'bg-[#d8ff3e] text-[#101310] hover:bg-[#cbf528]'
                  }`}
                >
                  {follow?.isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}
                  {follow?.isFollowing
                    ? t('Following')
                    : follow?.followsYou
                    ? t('Follow back')
                    : t('Follow')}
                </button>
                <button
                  type="button"
                  onClick={onMessage}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-black/15 bg-[#f7f8f4] px-4 py-2.5 text-sm font-black text-[#101310] transition hover:bg-black/5 dark:border-white/15 dark:bg-[#0B0B0C] dark:text-[#F7F8F4] dark:hover:bg-white/10 sm:flex-none sm:px-8"
                >
                  <MessageCircle size={16} /> {t('Message')}
                </button>
              </div>
            )}

            {error ? (
              <p role="alert" className="mt-3 text-xs font-bold text-red-600 dark:text-red-400">
                {tError(error)}
              </p>
            ) : null}
          </div>

          {(player.sports.length > 0 || details.length > 0) && (
            <div className={`${card} mt-4 p-6`}>
              {player.sports.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {player.sports.map((s) => (
                    <span
                      key={s.sport}
                      className="rounded-full bg-[#eef7cf] px-3 py-1 text-xs font-black text-[#5d7112] dark:bg-[#d8ff3e]/15 dark:text-[#d8ff3e]"
                    >
                      {tData(s.sport)} · {tData(s.level)}
                    </span>
                  ))}
                </div>
              )}
              {details.length > 0 && (
                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                  {details.map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-black/50 dark:text-[#F7F8F4]/55">{label}</dt>
                      <dd className="mt-0.5 font-bold text-[#101310] dark:text-[#F7F8F4]">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}

          {blockState === 'none' && (
            <>
            <h2 className="mb-3 mt-6 text-xs font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Posts')}
            </h2>
            {posts.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {posts.map((post) => (
                  <article key={post.id} className={`${card} overflow-hidden`}>
                    {(post.image_url || post.has_inline_photo) && (
                      <PostPhoto
                        post={post}
                        alt={t('Post attachment')}
                        className="aspect-square w-full object-cover"
                      />
                    )}
                    <div className="p-3">
                      <p className="line-clamp-4 text-xs font-semibold leading-relaxed text-[#101310] dark:text-[#F7F8F4]">
                        {post.content}
                      </p>
                      <div className="mt-2 flex items-center gap-3 text-[11px] font-bold text-black/50 dark:text-[#F7F8F4]/55">
                        <span className="inline-flex items-center gap-1">
                          <Heart size={12} /> {post.likes_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle size={12} /> {post.comment_count}
                        </span>
                        <span className="ml-auto truncate">
                          {tDate(new Date(post.created_at).toLocaleDateString('en-CA'))}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-black/15 p-10 text-center text-xs font-bold text-black/50 dark:border-white/15 dark:text-[#F7F8F4]/55">
                {t('No posts found.')}
              </div>
            )}
            </>
          )}
        </>
      )}

      {openList && (
        <FollowListModal
          playerId={playerId}
          kind={openList}
          onClose={() => setOpenList(null)}
          onOpenProfile={(id) => {
            setOpenList(null);
            onOpenProfile(id);
          }}
        />
      )}
    </section>
  );
}
