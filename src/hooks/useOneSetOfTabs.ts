import { useEffect } from 'react';
import { Platform } from 'react-native';
import { CommonActions, useIsFocused, useNavigation } from 'expo-router/react-navigation';

/** Past the hand-over from the reveal, which keeps Today covered for 650 ms. */
const SETTLED_MS = 1200;

/**
 * Keeps one set of tabs. A screen over the tabs, such as the reveal, replaces
 * itself with a page inside them, and the router answers with a second whole
 * set over the first. The hidden one would stay until the app closes, with its
 * own Today and its timers, and each day's reading would add another. Once the
 * new set has settled, the covered one is let go. Nothing on screen changes.
 *
 * Android keeps it: there the back button on a reading leads to the set below.
 */
export function useOneSetOfTabs() {
  const navigation = useNavigation();
  const focused = useIsFocused();

  useEffect(() => {
    if (!focused || Platform.OS === 'android') return;
    const timer = setTimeout(() => {
      const state = navigation.getState();
      if (!state) return;
      const top = state.routes[state.index];
      const routes = state.routes.filter((route) => route.key === top.key || route.name !== top.name);
      if (routes.length === state.routes.length) return;
      navigation.dispatch(CommonActions.reset({ ...state, routes, index: routes.length - 1 }));
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [focused, navigation]);
}
