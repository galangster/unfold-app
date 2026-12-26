import * as fs from 'fs';
import * as path from 'path';
import { renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useWidgetSync } from '@/hooks/useWidgetSync';
import { syncPrayerLights, syncWidgets } from '@/lib/widget-bridge';

let mockHasHydrated = true;
jest.mock('@/lib/store', () => ({ useHasHydrated: () => mockHasHydrated }));
let mockHasLock = false;
jest.mock('@/lib/journal-lock', () => ({ useJournalLock: (pick: (lock: { enabled: boolean }) => boolean) => pick({ enabled: mockHasLock }) }));
jest.mock('@/lib/widget-bridge', () => ({ syncWidgets: jest.fn(), syncPrayerLights: jest.fn() }));

describe('useWidgetSync', () => {
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasHydrated = true;
    mockHasLock = false;
  });

  it('syncs when the reader leaves the app, and at no other time', () => {
    const { unmount } = renderHook(() => useWidgetSync());
    const [, change] = listen.mock.calls[0];
    change('inactive');
    change('active');
    expect(syncWidgets).not.toHaveBeenCalled();
    change('background');
    expect(syncWidgets).toHaveBeenCalledTimes(1);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('waits for the store, since an empty one would clear the widgets', () => {
    mockHasHydrated = false;
    renderHook(() => useWidgetSync());
    expect(listen).not.toHaveBeenCalled();
    expect(syncPrayerLights).not.toHaveBeenCalled();
  });

  it('takes over the lamps touched on the widget at each opening of the app', () => {
    renderHook(() => useWidgetSync());
    expect(syncPrayerLights).toHaveBeenCalledTimes(1);
    listen.mock.calls[0][1]('active');
    expect(syncPrayerLights).toHaveBeenCalledTimes(2);
  });

  it('takes the words of the prayers off the widget as soon as the journal has a lock', () => {
    const { rerender } = renderHook(() => useWidgetSync());
    mockHasLock = true;
    rerender({});
    expect(syncPrayerLights).toHaveBeenCalledTimes(2);
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it('runs for the whole app', () => {
    expect(fs.readFileSync(path.join(__dirname, '../../app/_layout.tsx'), 'utf-8')).toContain('  useWidgetSync();');
  });
});
