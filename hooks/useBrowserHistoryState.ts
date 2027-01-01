'use client';

import { useEffect, useCallback } from 'react';

type HistoryState = {
  view?: string;
  venueId?: string | null;
  playerId?: string | null;
};

export function useBrowserHistorySync({
  activeView,
  setActiveView,
  selectedVenueId,
  onRestoreVenueById,
  onRestorePlayerId,
}: {
  activeView: string;
  setActiveView: (view: string) => void;
  selectedVenueId: string | null;
  onRestoreVenueById: (venueId: string | null) => void;
  onRestorePlayerId: (playerId: string | null) => void;
}) {
  // Push a new history entry whenever the view or open venue modal changes
  const navigateTo = useCallback(
    (
      nextView: string,
      nextVenueId: string | null = null,
      nextPlayerId: string | null = null
    ) => {
      const params = new URLSearchParams(window.location.search);

      if (nextView && nextView !== 'home') {
        params.set('view', nextView);
      } else {
        params.delete('view');
      }

      if (nextVenueId) {
        params.set('venue', nextVenueId);
      } else {
        params.delete('venue');
      }

      if (nextPlayerId) {
        params.set('player', nextPlayerId);
      } else {
        params.delete('player');
      }

      const queryString = params.toString();
      const newUrl = `${window.location.pathname}${queryString ? `?${queryString}` : ''}`;

      window.history.pushState(
        {
          view: nextView,
          venueId: nextVenueId,
          playerId: nextPlayerId,
        } satisfies HistoryState,
        '',
        newUrl
      );

      setActiveView(nextView);
      onRestoreVenueById(nextVenueId);
      onRestorePlayerId(nextPlayerId);
    },
    [setActiveView, onRestoreVenueById, onRestorePlayerId]
  );

  // Go to the page the user actually came from. Only entries pushed above carry a
  // `view`; without one this is the first page opened, and back would leave Motion.
  const goBack = useCallback(
    (fallbackView: string) => {
      if ((window.history.state as HistoryState | null)?.view) {
        window.history.back();
      } else {
        navigateTo(fallbackView);
      }
    },
    [navigateTo]
  );

  // Listen to Chrome Back / Forward button presses
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as HistoryState | null;
      const params = new URLSearchParams(window.location.search);

      const restoredView = state?.view || params.get('view') || 'home';
      const restoredVenueId =
        state?.venueId !== undefined ? state.venueId : params.get('venue');

      setActiveView(restoredView);
      onRestoreVenueById(restoredVenueId || null);
      onRestorePlayerId(params.get('player'));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setActiveView, onRestoreVenueById, onRestorePlayerId]);

  return { navigateTo, goBack };
}