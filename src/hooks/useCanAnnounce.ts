import { useEffect, useState } from 'react';
import { readCanAnnounce, refreshRemoteConfig, subscribeRemoteConfig } from '@/lib/remote-config';

/** True only on the phone of Unfold's owner. */
export function useCanAnnounce(): boolean {
  const [can, setCan] = useState(() => readCanAnnounce(Date.now()));
  useEffect(() => {
    const read = () => setCan(readCanAnnounce(Date.now()));
    const unsubscribe = subscribeRemoteConfig(read);
    // A fetch that finished between the first render and this effect has no listener to tell.
    read();
    void refreshRemoteConfig();
    return unsubscribe;
  }, []);
  return can;
}
