import renderer, { act } from 'react-test-renderer';

const mockShareJournal = jest.fn();
const mockShowDialog = jest.fn();
const mockAsked = jest.fn();
let mockSheet: any;
jest.mock('@/lib/exported-pages', () => ({ exportedPages: () => ['page'] }));
jest.mock('@/lib/journal-export', () => ({ shareJournal: (...args: unknown[]) => mockShareJournal(...args) }));
jest.mock('@/lib/pdf-export', () => ({ isPDFExportSupported: () => true }));
jest.mock('@/lib/dialog', () => ({ showDialog: (...args: unknown[]) => mockShowDialog(...args) }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), warn: jest.fn() } }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => ({ journalEntries: [], notes: [], devotionals: [] }) } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/icons', () => ({ ExportIcon: 'Icon', FilePdfIcon: 'Icon', FileTextIcon: 'Icon' }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: 'PressFade' }));
jest.mock('@/components/ui/Spinner', () => ({ Spinner: 'Spinner' }));
jest.mock('@/components/ui/ActionSheet', () => ({ ActionSheet: (props: any) => { mockSheet = props; return null; } }));

import { useJournalLock } from '@/lib/journal-lock';
import { SaveCopy } from '../SaveCopy';

describe('saving a copy', () => {
  let tree: renderer.ReactTestRenderer;
  const open = (asked = false) => act(() => { tree = renderer.create(<SaveCopy asked={asked} onAsked={mockAsked} />); });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const press = (id: string) => mockSheet.actions.find((action: any) => action.id === id).onPress();
  /** Picks a kind and waits until that has led to a call. The test itself still says which call it must be. */
  const pick = (id: string, called: jest.Mock) => act(async () => {
    press(id);
    for (let waited = 0; called.mock.calls.length === 0 && waited < 4000; waited += 5) await wait(5);
  });
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => act(() => tree.unmount()));

  it('asks which kind once the button is pressed, or when the companion sent the reader', () => {
    open();
    expect(mockSheet.visible).toBe(false);
    act(() => tree.root.findByType('PressFade' as any).props.onPress());
    expect(mockSheet.visible).toBe(true);
    act(() => mockSheet.onClose());
    // The same calendar, asked again from the chat.
    act(() => tree.update(<SaveCopy asked onAsked={mockAsked} />));
    expect(mockSheet.visible).toBe(true);
    expect(mockAsked).toHaveBeenCalledTimes(1);
  });

  it('shows that it is busy until the file is there', async () => {
    let done!: () => void;
    mockShareJournal.mockReturnValue(new Promise<void>((resolve) => { done = resolve; }));
    open();
    await pick('pdf', mockShareJournal);
    expect(mockShareJournal).toHaveBeenCalledWith(['page'], 'pdf', expect.any(Date), expect.any(Function));
    expect(tree.root.findAllByType('PressFade' as any)).toHaveLength(0);
    act(() => tree.update(<SaveCopy asked onAsked={mockAsked} />));
    expect(mockSheet.visible).toBe(false);
    await act(async () => done());
    expect(tree.root.findAllByType('PressFade' as any)).toHaveLength(1);
    expect(mockShowDialog).not.toHaveBeenCalled();
  });

  it('makes no copy of a locked journal', async () => {
    useJournalLock.setState({ enabled: true, opened: false });
    open(true);
    await act(async () => { press('markdown'); await wait(40); });
    expect(mockShareJournal).not.toHaveBeenCalled();
    act(() => useJournalLock.setState({ enabled: false }));
    await pick('markdown', mockShareJournal);
    expect(mockShareJournal).toHaveBeenCalledTimes(1);
  });

  it('says when it failed, and can be tried again', async () => {
    mockShareJournal.mockRejectedValue(new Error('disk full'));
    open();
    await pick('markdown', mockShowDialog);
    expect(mockShowDialog).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByType('PressFade' as any)).toHaveLength(1);
  });
});
