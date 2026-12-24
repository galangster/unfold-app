import renderer, { act } from 'react-test-renderer';
import { Duration } from '@/constants/animations';
import { BookOpenIcon } from '@/components/icons';
import { ActionSheet } from '../ActionSheet';

jest.mock('@/constants/animations', () => ({ Duration: { fast: 150 } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: require('@/constants/colors').DarkColors }) }));
let mockLeft: (() => void) | null = null;
jest.mock('../Sheet', () => ({
  Sheet: ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: (dismiss: () => void) => React.ReactNode }) =>
    visible ? children(() => { mockLeft = onClose; }) : null,
}));

describe('ActionSheet', () => {
  beforeEach(() => { jest.useFakeTimers(); mockLeft = null; });
  afterEach(() => jest.useRealTimers());

  it('runs the first choice, once, and only after the sheet has left', () => {
    const share = jest.fn(), remove = jest.fn(), onClose = jest.fn();
    const actions = [
      { id: 'share', Icon: BookOpenIcon, title: 'Share cover', detail: 'A picture', onPress: share },
      { id: 'delete', Icon: BookOpenIcon, title: 'Delete', destructive: true, onPress: remove },
    ];
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<ActionSheet visible title="A book" actions={actions} onClose={onClose} />); });
    const row = (id: string) => tree.root.findAll((n) => n.props.testID === `action-${id}` && typeof n.props.onPress === 'function')[0].props;
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Share cover. A picture').length).toBeGreaterThan(0);

    act(() => { row('share').onPress(); row('delete').onPress(); });
    expect(onClose).not.toHaveBeenCalled();
    act(() => mockLeft?.());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(share).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(Duration.fast); });
    expect(share).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('does nothing when it is only closed', () => {
    const share = jest.fn();
    act(() => { renderer.create(<ActionSheet visible title="A book" actions={[{ id: 'share', Icon: BookOpenIcon, title: 'Share', onPress: share }]} onClose={jest.fn()} />); });
    act(() => { mockLeft?.(); jest.runAllTimers(); });
    expect(share).not.toHaveBeenCalled();
  });
});
