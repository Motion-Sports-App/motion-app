'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Loader2, MessageCircle, Search, Send } from 'lucide-react';
import PlayerActionsMenu from '@/components/PlayerActionsMenu';
import PlayerRow from '@/components/PlayerRow';
import { useLanguage } from '@/components/LanguageProvider';
import {
  MAX_MESSAGE_LENGTH,
  MESSAGE_PAGE_SIZE,
  messageService,
  type Conversation,
  type DirectMessage,
} from '@/lib/services/messageService';
import { moderationService, type BlockState } from '@/lib/services/moderationService';
import { socialService, type PublicProfile } from '@/lib/services/socialService';

const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
const localTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Add messages without duplicates; later copies win so read receipts update. */
const mergeMessages = (current: DirectMessage[], incoming: DirectMessage[]) => {
  const byId = new Map(current.map((m) => [m.id, m]));
  incoming.forEach((m) => byId.set(m.id, m));
  return [...byId.values()].sort((a, b) => a.id - b.id);
};

export default function MessagesView({
  currentUserId,
  partnerId,
  onSelectPartner,
  onOpenProfile,
  onFindPlayers,
}: {
  currentUserId: string;
  partnerId: string | null;
  onSelectPartner: (id: string | null) => void;
  onOpenProfile: (id: string) => void;
  onFindPlayers: () => void;
}) {
  const { t, tDate, tError } = useLanguage();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      messageService
        .getConversations()
        .then((list) => {
          if (cancelled) return;
          setConversations(list);
          setError(null);
        })
        .catch((err) => !cancelled && setError(err));
    load();
    const unsubscribe = messageService.subscribe(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [currentUserId]);

  const activeId = partnerId === currentUserId ? null : partnerId;

  return (
    <section className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
      <div className="flex h-[calc(100dvh-8.5rem)] min-h-[420px] overflow-hidden rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] shadow-sm">
        {/* Conversation list: hidden on phones while a chat is open */}
        <div
          className={`w-full flex-col border-black/10 dark:border-white/10 md:flex md:w-80 md:shrink-0 md:border-r ${
            activeId ? 'hidden' : 'flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 px-5 py-4">
            <h1 className="text-base font-black text-[#0B0B0C] dark:text-white">
              {t('Messages')}
            </h1>
            <button
              type="button"
              onClick={onFindPlayers}
              aria-label={t('Find players')}
              title={t('Find players')}
              className="rounded-full p-2 text-[#FF5A36] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Search size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {error ? (
              <p role="alert" className="p-4 text-center text-xs font-bold text-red-600 dark:text-red-400">
                {tError(error)}
              </p>
            ) : !conversations ? (
              <div className="flex justify-center py-10">
                <Loader2 size={22} className="animate-spin text-[#FF5A36]" />
              </div>
            ) : conversations.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
                {t("No messages yet. Open a player's profile to message them.")}
              </p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.partner.id}
                  className={`flex items-center gap-2 rounded-2xl p-2.5 transition ${
                    c.partner.id === activeId
                      ? 'bg-[#FFF2EF] dark:bg-[#FF5A36]/15'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <PlayerRow
                    profile={c.partner}
                    subtitle={
                      c.sender_id === currentUserId
                        ? t('You: {message}', { message: c.body })
                        : c.body
                    }
                    onClick={() => onSelectPartner(c.partner.id)}
                  />
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[10px] text-black/45 dark:text-white/50">
                      {localDay(c.created_at) === localDay(new Date().toISOString())
                        ? localTime(c.created_at)
                        : tDate(localDay(c.created_at))}
                    </span>
                    {c.unread_count > 0 && (
                      <span className="grid h-4 min-w-[16px] place-items-center rounded-full bg-[#FF5A36] px-1 text-[9px] font-black text-white">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Open chat */}
        <div className={`min-w-0 flex-1 flex-col md:flex ${activeId ? 'flex' : 'hidden'}`}>
          {activeId ? (
            <ChatThread
              key={activeId}
              currentUserId={currentUserId}
              partnerId={activeId}
              onBack={() => onSelectPartner(null)}
              onOpenProfile={onOpenProfile}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-xs font-bold text-black/50 dark:text-white/55">
              <MessageCircle size={32} className="text-[#FF5A36]" />
              {t('Choose a conversation to start chatting.')}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ChatThread({
  currentUserId,
  partnerId,
  onBack,
  onOpenProfile,
}: {
  currentUserId: string;
  partnerId: string;
  onBack: () => void;
  onOpenProfile: (id: string) => void;
}) {
  const { t, tDate, tError } = useLanguage();
  const [partner, setPartner] = useState<PublicProfile | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasEarlier, setHasEarlier] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [blockState, setBlockState] = useState<BlockState>('none');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let firstLoad = true;

    const load = async () => {
      try {
        const page = await messageService.getMessages(currentUserId, partnerId);
        if (cancelled) return;
        setMessages((prev) => mergeMessages(prev, page));
        if (firstLoad) setHasEarlier(page.length === MESSAGE_PAGE_SIZE);
        firstLoad = false;

        const hasUnread = page.some((m) => m.sender_id === partnerId && !m.read_at);
        if (hasUnread && document.visibilityState === 'visible') {
          await messageService.markRead(currentUserId, partnerId);
        }
      } catch (err) {
        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    socialService
      .getProfiles([partnerId])
      .then(([profile]) => !cancelled && setPartner(profile ?? null))
      .catch((err) => !cancelled && setError(err));
    load();
    const unsubscribe = messageService.subscribe(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [currentUserId, partnerId]);

  const loadBlockState = useCallback(
    () =>
      moderationService
        .getBlocks()
        .then((blocks) => setBlockState(blocks.get(partnerId) ?? 'none'))
        .catch(setError),
    [partnerId]
  );
  useEffect(() => {
    loadBlockState();
  }, [loadBlockState]);

  // Jump to the newest message, but stay put when earlier ones are loaded
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  const handleLoadEarlier = useCallback(async () => {
    const el = scrollRef.current;
    const heightBefore = el?.scrollHeight ?? 0;
    setLoadingEarlier(true);
    try {
      const page = await messageService.getMessages(
        currentUserId,
        partnerId,
        messages[0]?.id
      );
      setMessages((prev) => mergeMessages(prev, page));
      setHasEarlier(page.length === MESSAGE_PAGE_SIZE);
      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - heightBefore;
      });
    } catch (err) {
      setError(err);
    } finally {
      setLoadingEarlier(false);
    }
  }, [currentUserId, partnerId, messages]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || sending || !partner) return;
    setSending(true);
    setError(null);
    try {
      const sent = await messageService.send(currentUserId, partnerId, body);
      setMessages((prev) => mergeMessages(prev, [sent]));
      setDraft('');
    } catch (err) {
      setError(err); // the draft stays in the box so it can be sent again
      loadBlockState(); // they may have blocked this user since the chat opened
    } finally {
      setSending(false);
    }
  };

  const lastMessage = messages[messages.length - 1];

  return (
    <>
      <div className="flex items-center gap-2 border-b border-black/10 dark:border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('Back to messages')}
          className="rounded-full p-1.5 text-black/60 hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10 md:hidden"
        >
          <ChevronLeft size={18} />
        </button>
        {partner && (
          <>
            <PlayerRow profile={partner} onClick={() => onOpenProfile(partner.id)} />
            <PlayerActionsMenu
              currentUserId={currentUserId}
              playerId={partner.id}
              playerName={partner.display_name}
              isBlocked={blockState === 'by-me'}
              onBlockChange={() => {
                setError(null);
                loadBlockState();
              }}
            />
          </>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 size={22} className="animate-spin text-[#FF5A36]" />
          </div>
        ) : (
          <>
            {hasEarlier && (
              <button
                type="button"
                onClick={handleLoadEarlier}
                disabled={loadingEarlier}
                className="mx-auto mb-3 block rounded-full border border-black/15 dark:border-white/15 px-4 py-1.5 text-[11px] font-bold text-black/60 hover:bg-black/5 disabled:opacity-50 dark:text-white/65 dark:hover:bg-white/10"
              >
                {t('Load earlier messages')}
              </button>
            )}
            {messages.length === 0 && !error && partner && (
              <p className="py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
                {t('Say hi to {name}!', { name: partner.display_name })}
              </p>
            )}
            {messages.map((m, idx) => {
              const mine = m.sender_id === currentUserId;
              const day = localDay(m.created_at);
              const newDay = idx === 0 || localDay(messages[idx - 1].created_at) !== day;
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <p className="my-3 text-center text-[10px] font-bold text-black/45 dark:text-white/50">
                      {tDate(day)}
                    </p>
                  )}
                  <div className={`mb-1.5 flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'bg-[#FF5A36] text-white'
                          : 'bg-black/5 text-[#0B0B0C] dark:bg-white/10 dark:text-white'
                      }`}
                    >
                      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                      <p className="mt-0.5 text-right text-[10px] opacity-70">
                        {localTime(m.created_at)}
                      </p>
                    </div>
                  </div>
                </Fragment>
              );
            })}
            {lastMessage?.sender_id === currentUserId && lastMessage.read_at && (
              <p className="text-right text-[10px] font-bold text-black/45 dark:text-white/50">
                {t('Seen')}
              </p>
            )}
          </>
        )}
      </div>

      {error && blockState === 'none' ? (
        <p role="alert" className="px-4 pb-2 text-xs font-bold text-red-600 dark:text-red-400">
          {tError(error)}
        </p>
      ) : null}

      {blockState !== 'none' ? (
        <p className="border-t border-black/10 p-5 text-center text-xs font-bold text-black/55 dark:border-white/10 dark:text-white/60">
          {blockState === 'by-me'
            ? t('You blocked this player.')
            : t("You can't message this player.")}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-end gap-2 border-t border-black/10 dark:border-white/10 p-3"
        >
          <textarea
            rows={1}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter also confirms Thai/Chinese keyboard suggestions: don't send then
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={t('Type a message...')}
            aria-label={t('Type a message...')}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-3xl border border-black/15 dark:border-white/15 bg-transparent px-4 py-2.5 text-sm text-[#0B0B0C] dark:text-white outline-none [field-sizing:content] focus:border-[#FF5A36]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending || !partner}
            aria-label={t('Send')}
            className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-[#FF5A36] text-white transition hover:bg-[#E54724] disabled:opacity-40"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </form>
      )}
    </>
  );
}
