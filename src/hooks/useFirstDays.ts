import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

import { runFirstDays } from '@/lib/first-days';
import { areFirstDaysPending, readFirstDays, subscribeFirstDays, type FirstDaysRecord } from '@/lib/first-days-record';
import { buildInitialArcUserContext, type InitialArcUserSource } from '@/lib/generation-api';
import { useUnfoldStore } from '@/lib/store';

/** How long a screen waits before it goes on by itself, after each run that ended without the days (ms). */
export const FIRST_DAYS_RETRY_MS = [5_000, 20_000, 60_000, 180_000];

/** Where the reader's three free days stand. Null for a reader who never got any. */
export function useFirstDaysRecord(): FirstDaysRecord | null {
  return useSyncExternalStore(subscribeFirstDays, readFirstDays, readFirstDays);
}

/**
 * Brings the three free days to the phone, in setup and then on Today. While
 * they are still on their way, each time the screen opens, the app comes back
 * or the connection returns, the wait goes on from where it was. A screen that
 * stays open goes on by itself a few times, further apart each time.
 */
export function useFirstDays({ focused, profile }: {
  focused: boolean;
  /** What the reader told setup, before it is saved. The saved profile without it. */
  profile?: () => InitialArcUserSource;
}): FirstDaysRecord | null {
  const record = useFirstDaysRecord();
  const pending = areFirstDaysPending(record);
  const [isOnline, setIsOnline] = useState(true);
  const [returns, setReturns] = useState(0);
  const focusedRef = useRef(focused);
  focusedRef.current = focused;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    if (!pending) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setReturns((count) => count + 1);
    });
    const unsubscribe = NetInfo.addEventListener((network) => {
      setIsOnline(Boolean(network.isConnected && network.isInternetReachable !== false));
    });
    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, [pending]);

  useEffect(() => {
    if (!pending || !focused || !isOnline) return;
    let left = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const goOn = async (attempt: number) => {
      await runFirstDays({
        context: () => {
          const user = profileRef.current?.() ?? useUnfoldStore.getState().user;
          return user ? buildInitialArcUserContext(user) : null;
        },
        isCancelled: () => !focusedRef.current,
      });
      const wait = FIRST_DAYS_RETRY_MS[attempt];
      if (left || wait === undefined || !areFirstDaysPending(readFirstDays())) return;
      timer = setTimeout(() => { void goOn(attempt + 1); }, wait);
    };
    void goOn(0);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [pending, focused, isOnline, returns]);

  return record;
}
