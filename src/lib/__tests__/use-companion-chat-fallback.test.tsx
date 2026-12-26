import React from 'react';
import { AppState } from 'react-native';

const renderer = require('react-test-renderer');
const { act } = renderer;

const testRenderers: Array<ReturnType<typeof renderer.create>> = [];
function createTestRenderer(element: React.ReactElement) {
  const tree = renderer.create(element);
  testRenderers.push(tree);
  return tree;
}

afterEach(async () => {
  await act(async () => {
    testRenderers.splice(0).forEach((tree) => tree.unmount());
  });
});

const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

jest.mock('expo/fetch', () => ({
  fetch: (...args: Parameters<typeof fetch>) => mockFetch(...args),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
  sanitizeForPrompt: (value: string, maxLength = 2000) => value.slice(0, maxLength),
}));

jest.mock('@/lib/logger', () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

const mockRemember = jest.fn((_notes: readonly string[]): string[] => []);
const mockForget = jest.fn();
jest.mock('../companion-memory', () => ({
  companionMemory: () => ({ on: true, readsNotes: false, notes: [] }),
  rememberNotes: (notes: readonly string[]) => mockRemember(notes).map((id) => ({ id, text: id, at: 1 })),
  forgetNotes: (ids: readonly string[]) => mockForget(ids),
}));

jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => store.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: jest.fn((key: string) => {
        store.delete(key);
      }),
    },
    getDeviceId: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    __clearMockStorage: () => store.clear(),
  };
});

type MockUser = {
  name: string;
  hasCompletedOnboarding: boolean;
  companionPersonality?: string;
};

const mockUnfoldState: {
  user: MockUser | null;
  companionName: null;
  currentDevotionalId: string | null;
  devotionals: unknown[];
  streakCurrent: number;
} = {
  user: { name: 'Nick', hasCompletedOnboarding: true, companionPersonality: undefined },
  companionName: null,
  currentDevotionalId: null,
  devotionals: [],
  streakCurrent: 0,
};

jest.mock('../store', () => {
  const useUnfoldStore = (selector: (state: typeof mockUnfoldState) => unknown) => selector(mockUnfoldState);
  useUnfoldStore.getState = () => mockUnfoldState;
  return { useUnfoldStore };
});

jest.mock('../companion-service', () => ({
  generateConversationTitle: jest.fn(async () => null),
}));

import { useCompanionChat } from '../use-companion-chat';
import { useCompanionChatStore } from '../companion-chat-store';
import { COMPANION_ERROR_CAPACITY, COMPANION_ERROR_CONNECTION, companionFacingError } from '../companion-error-copy';
import { FALLBACK_SUGGESTIONS, FALLBACK_SUGGESTIONS_PER_REPLY } from '../companion-suggestions';

const completedMockUser = (): MockUser => ({
  name: 'Nick',
  hasCompletedOnboarding: true,
  companionPersonality: undefined,
});

function getMockGetAuthHeaders(): jest.Mock {
  return (jest.requireMock('@/lib/api-config') as { getAuthHeaders: jest.Mock }).getAuthHeaders;
}

beforeEach(() => {
  mockUnfoldState.user = completedMockUser();
  mockUnfoldState.currentDevotionalId = null;
  mockUnfoldState.devotionals = [];
});

function streamingResponseWithoutDone() {
  const reader = {
    read: jest.fn(async () => ({ done: true, value: undefined })),
    releaseLock: jest.fn(),
  };

  return {
    ok: true,
    body: {
      getReader: () => reader,
    },
  };
}

function streamingResponseFromChunks(chunks: string[]) {
  const encoder = new TextEncoder();
  const reader = {
    read: jest.fn(async () => {
      const chunk = chunks.shift();
      if (chunk === undefined) {
        return { done: true, value: undefined };
      }
      return { done: false, value: encoder.encode(chunk) };
    }),
    releaseLock: jest.fn(),
  };

  return {
    ok: true,
    body: {
      getReader: () => reader,
    },
  };
}

function heldOpenStream(firstChunk?: string) {
  const encoder = new TextEncoder();
  let firstRead = true;
  const reader = {
    read: jest.fn(() => {
      if (firstRead && firstChunk !== undefined) {
        firstRead = false;
        return Promise.resolve({ done: false, value: encoder.encode(firstChunk) });
      }
      return new Promise<never>(() => {});
    }),
    cancel: jest.fn(() => new Promise<void>(() => {})),
    releaseLock: jest.fn(),
  };

  return {
    response: { ok: true, body: { getReader: () => reader } },
    reader,
  };
}

function jsonResponse(payload: unknown) {
  return {
    ok: true,
    json: async () => payload,
  };
}

function streamingRejectedResponse(status = 406) {
  return {
    ok: false,
    status,
    headers: { get: () => null },
    text: async () => '',
  };
}

function sentCompanionPayload(callIndex = 0) {
  const body = mockFetch.mock.calls[callIndex]?.[1]?.body;
  if (typeof body !== 'string') {
    throw new Error('Expected companion request body');
  }
  return JSON.parse(body) as {
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    conversationId?: string;
    context: Record<string, unknown>;
  };
}

const CAN_DO = ['look.theme'];

function HookHarness({ onReady }: { onReady: (hook: ReturnType<typeof useCompanionChat>) => void }) {
  const hook = useCompanionChat({ canDo: CAN_DO });
  onReady(hook);
  return null;
}

/** Mounts the hook and returns a getter for its latest render. */
async function renderHook() {
  let hook!: ReturnType<typeof useCompanionChat>;
  await act(async () => {
    createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
    await Promise.resolve();
  });
  return () => hook;
}

/** The stream's done frame with the given fields. */
const doneFrame = (frame: Record<string, unknown>) => `data: ${JSON.stringify({ d: true, ...frame })}\n\n`;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('onboarding profile prerequisite', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    getMockGetAuthHeaders().mockClear();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it.each([
    ['has no profile', null],
    ['has not completed onboarding', { name: 'Nick', hasCompletedOnboarding: false }],
  ])('does not start or send a new turn when the reader %s', async (_label, user) => {
    mockUnfoldState.user = user;
    mockFetch.mockResolvedValue(streamingResponseFromChunks([
      'data: {"t":"This must not be requested."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('Can I bypass onboarding?');
    });

    expect(outcome).toBe('noop');
    expect(getMockGetAuthHeaders()).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(useCompanionChatStore.getState().conversations).toHaveLength(0);
  });

  it('does not regenerate a prior reply after the onboarding profile is cleared', async () => {
    act(() => {
      const store = useCompanionChatStore.getState();
      store.addMessage({ id: 'user-1', role: 'user', content: 'Original question', timestamp: 1, status: 'sent' });
      store.addMessage({ id: 'companion-1', role: 'companion', content: 'Original reply', timestamp: 2, status: 'complete' });
    });
    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });
    mockUnfoldState.user = null;

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.regenerateReply({ companionId: 'companion-1' });
    });

    expect(outcome).toBe('noop');
    expect(getMockGetAuthHeaders()).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(useCompanionChatStore.getState().conversations[0]?.messages).toEqual([
      expect.objectContaining({ id: 'user-1', content: 'Original question', status: 'sent' }),
      expect.objectContaining({ id: 'companion-1', content: 'Original reply', status: 'complete' }),
    ]);
  });
});

describe('sendMessage outcome', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockUnfoldState.user = completedMockUser();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('uses a changed personality on the next reply in the same conversation', async () => {
    mockFetch.mockImplementation(async () => streamingResponseFromChunks([
      'data: {"t":"Hello."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));
    let hook!: ReturnType<typeof useCompanionChat>;
    const onReady = (next: ReturnType<typeof useCompanionChat>) => { hook = next; };
    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => { tree = createTestRenderer(<HookHarness onReady={onReady} />); });
    await act(async () => { await hook.sendMessage('First question'); });
    expect(JSON.parse(mockFetch.mock.calls[0][1].body).context.companionPersonality).toBe('gentle');
    mockUnfoldState.user = { ...mockUnfoldState.user!, companionPersonality: 'encouraging' };
    await act(async () => { tree.update(<HookHarness onReady={onReady} />); });
    await act(async () => { await hook.sendMessage('Next'); });
    const lastRequest = mockFetch.mock.calls.at(-1);
    expect(JSON.parse(lastRequest[1].body).context.companionPersonality).toBe('encouraging');
  });

  it('resolves "noop" when called while streaming', async () => {
    // A fetch that never resolves — keeps the hook in streaming state
    let resolveFirst!: () => void;
    mockFetch
      .mockReturnValueOnce(
        new Promise<never>((res) => { resolveFirst = () => res(streamingResponseWithoutDone() as any); }),
      )
      .mockResolvedValue(streamingResponseWithoutDone());

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    // Start a send (streaming begins, never resolves)
    let firstSend!: ReturnType<typeof useCompanionChat>['sendMessage'] extends (...a: any[]) => infer R ? R : never;
    act(() => { firstSend = hook!.sendMessage('first message'); });

    // While streaming, call sendMessage again — should return 'noop'
    let secondOutcome!: string;
    await act(async () => {
      secondOutcome = await hook!.sendMessage('again');
    });

    expect(secondOutcome).toBe('noop');
    expect(mockFetch).toHaveBeenCalledTimes(1); // only one real fetch

    // Resolve the first send to clean up
    resolveFirst();
    await act(async () => { await firstSend; });
  });

  it('resolves "error" without retrying when fetch fails before a response', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome!: string;
    await act(async () => {
      outcome = await hook!.sendMessage('hi');
    });

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const companion = useCompanionChatStore
      .getState()
      .conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    expect(companion?.status).toBe('error');
  });

  it('resolves "sent" on a successful exchange', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Hello"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome!: string;
    await act(async () => {
      outcome = await hook!.sendMessage('Hello');
    });

    expect(outcome).toBe('sent');
  });

  it('ends request state on the done event without waiting for stream EOF or reader cancellation', async () => {
    const stream = heldOpenStream(
      'data: {"t":"Complete answer"}\n\ndata: {"d":true,"s":["Continue"]}\n\n',
    );
    mockFetch.mockResolvedValueOnce(stream.response as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('Finish this answer');
    });

    expect(outcome).toBe('sent');
    expect(hook!.isStreaming).toBe(false);
    expect(stream.reader.cancel).toHaveBeenCalledTimes(1);
    expect(stream.reader.read).toHaveBeenCalledTimes(1);
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(reply).toMatchObject({ status: 'complete', content: 'Complete answer' });
  });

  it('skips null and primitive SSE payloads before a valid done event', async () => {
    const stream = heldOpenStream(
      'data: null\n\ndata: 42\n\ndata: "ignored"\n\n' +
      'data: {"t":"Valid answer"}\n\ndata: {"d":true,"s":[]}\n\n',
    );
    mockFetch.mockResolvedValueOnce(stream.response as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('Ignore invalid events');
    });

    expect(outcome).toBe('sent');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(stream.reader.cancel).toHaveBeenCalledTimes(1);
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(reply).toMatchObject({ status: 'complete', content: 'Valid answer' });
  });

  it('aborts during auth without starting a later fetch', async () => {
    const { getAuthHeaders } = jest.requireMock('@/lib/api-config') as { getAuthHeaders: jest.Mock };
    let releaseAuth!: () => void;
    getAuthHeaders.mockImplementationOnce(() => new Promise((resolve) => {
      releaseAuth = () => resolve({ 'Content-Type': 'application/json' });
    }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    act(() => {
      pending = hook!.sendMessage('Cancel before auth finishes');
    });
    expect(hook!.isStreaming).toBe(true);

    let outcome: unknown;
    await act(async () => {
      hook!.stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('error');
    expect(hook!.isStreaming).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();

    releaseAuth();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('answers a message whose reply was stopped early, without writing it twice', async () => {
    const stream = heldOpenStream();
    mockFetch.mockResolvedValueOnce(stream.response as any);
    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.sendMessage('Why wait?');
      await Promise.resolve();
    });
    await act(async () => {
      hook!.stopGeneration();
      await pending;
    });
    const stored = () => useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(stored().map((message) => message.role)).toEqual(['user']);
    const userId = stored()[0].id;
    const callsBefore = mockFetch.mock.calls.length;

    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Because you hope."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]) as any);
    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.answerLastMessage();
    });

    expect(outcome).toBe('sent');
    expect(stored().map((message) => message.role)).toEqual(['user', 'companion']);
    expect(stored()[0].id).toBe(userId);
    expect(stored()[1]).toMatchObject({ status: 'complete', content: 'Because you hope.' });
    const body = JSON.parse((mockFetch.mock.calls[callsBefore][1] as { body: string }).body);
    expect(body.messages).toEqual([{ role: 'user', content: 'Why wait?' }]);

    // With a reply in place there is nothing left to ask again.
    await act(async () => {
      outcome = await hook!.answerLastMessage();
    });
    expect(outcome).toBe('noop');
  });

  it('sends streamConversationId and includes the current user turn once', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Hello"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.sendMessage('How should I pray?');
    });

    const payload = sentCompanionPayload();
    const conversationId = useCompanionChatStore.getState().conversations[0]?.id;
    expect(payload.conversationId).toBe(conversationId);
    expect(payload.messages.filter((message) => message.role === 'user' && message.content === 'How should I pray?')).toHaveLength(1);
    expect(useCompanionChatStore.getState().conversations[0]?.messages.filter((message) => message.role === 'user')).toHaveLength(1);
  });

  it('keeps the request conversationId on the stream conversation after a switch during auth', async () => {
    const { getAuthHeaders } = jest.requireMock('@/lib/api-config') as { getAuthHeaders: jest.Mock };
    let releaseAuth!: () => void;
    getAuthHeaders.mockImplementationOnce(() => new Promise((resolve) => {
      releaseAuth = () => resolve({ 'Content-Type': 'application/json' });
    }));
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Hello"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let send!: Promise<string>;
    await act(async () => {
      send = hook!.sendMessage('Stay on this thread');
      await wait(10);
    });
    const streamId = useCompanionChatStore.getState().conversations[0]?.id;
    act(() => {
      useCompanionChatStore.getState().startNewConversation();
    });
    await act(async () => {
      releaseAuth();
      await send;
    });

    expect(sentCompanionPayload().conversationId).toBe(streamId);
  });
});

describe('retry error replies in place', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('retries the latest failed reply in place without appending another user turn', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Retried"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Failed', timestamp: 2, status: 'error' },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome!: string;
    await act(async () => {
      outcome = await hook!.regenerateReply({ companionId: 'e1' });
    });

    expect(outcome).toBe('sent');
    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages.filter((message) => message.role === 'user')).toHaveLength(1);
    expect(messages.find((message) => message.id === 'e1')).toMatchObject({
      status: 'complete',
      content: 'Retried',
      interrupted: false,
    });
    expect(sentCompanionPayload().messages).toEqual([{ role: 'user', content: 'Question' }]);
  });

  it.each([
    ['the server reports an error', () => streamingResponseFromChunks(['data: {"error":"Model overloaded"}\n\n']), COMPANION_ERROR_CAPACITY],
    ['the connection fails', () => Promise.reject(new TypeError('Network request failed')), COMPANION_ERROR_CONNECTION],
  ])('brings the half reply back when trying again gets nothing because %s', async (_, respond, cause) => {
    mockFetch.mockImplementation(async () => respond());
    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Hagar was sent away with', timestamp: 2, status: 'error', interrupted: true },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });
    let outcome!: string;
    await act(async () => {
      outcome = await hook!.regenerateReply({ companionId: 'e1' });
    });

    expect(outcome).toBe('error');
    const reply = useCompanionChatStore.getState().conversations[0]?.messages?.[1];
    expect(reply).toMatchObject({ content: 'Hagar was sent away with', status: 'error', interrupted: true });
    expect(companionFacingError(reply?.errorCopy)).toBe(cause);
  });

  it('retries an older failed reply without rewriting a later one or sending later exchanges', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Older recovered"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Older question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Failed', timestamp: 2, status: 'error' },
          { id: 'u2', role: 'user', content: 'Later question', timestamp: 3, status: 'sent' },
          { id: 'c2', role: 'companion', content: 'Later reply', timestamp: 4, status: 'complete' },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Older question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.regenerateReply({ companionId: 'e1' });
    });

    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages.map((message) => message.id)).toEqual(['u1', 'e1', 'u2', 'c2']);
    expect(messages.find((message) => message.id === 'e1')?.content).toBe('Older recovered');
    expect(messages.find((message) => message.id === 'c2')?.content).toBe('Later reply');
    expect(sentCompanionPayload().messages.map((message) => message.content)).toEqual(['Older question']);
  });

  it('exposes the older reply id while that row is actively retrying', async () => {
    const stream = heldOpenStream();
    mockFetch.mockResolvedValueOnce(stream.response as any);
    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Older question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Failed', timestamp: 2, status: 'error' },
          { id: 'u2', role: 'user', content: 'Later question', timestamp: 3, status: 'sent' },
          { id: 'c2', role: 'companion', content: 'Later reply', timestamp: 4, status: 'complete' },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Older question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.regenerateReply({ companionId: 'e1' });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(hook!.activeRequestCompanionId).toBe('e1');
    const messagesDuringRetry = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messagesDuringRetry.find((message) => message.id === 'e1')?.status).toBe('streaming');
    expect(messagesDuringRetry.find((message) => message.id === 'c2')?.status).toBe('complete');

    await act(async () => {
      hook!.stopGeneration();
      await pending;
    });
    expect(hook!.activeRequestCompanionId).toBeNull();
  });

  it('keeps the no-double-send gate while a retry is in flight', async () => {
    let release!: () => void;
    mockFetch.mockReturnValueOnce(new Promise((resolve) => {
      release = () => resolve(streamingResponseFromChunks([
        'data: {"t":"Later"}\n\n',
        'data: {"d":true,"s":[]}\n\n',
      ]) as never);
    }));

    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Failed', timestamp: 2, status: 'error' },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let first!: Promise<string>;
    act(() => {
      first = hook!.regenerateReply({ companionId: 'e1' });
    });
    expect(hook!.isStreaming).toBe(true);
    let second!: string;
    await act(async () => {
      second = await hook!.regenerateReply({ companionId: 'e1' });
    });
    expect(second).toBe('noop');
    release();
    await act(async () => { await first; });
    expect(hook!.isStreaming).toBe(false);
  });

  it('restores the original reply when regeneration stops before any text', async () => {
    const stream = heldOpenStream();
    mockFetch.mockResolvedValueOnce(stream.response as any);
    useCompanionChatStore.setState({
      activeConversationId: 'c1',
      conversations: [{
        id: 'c1',
        messages: [
          { id: 'u1', role: 'user', content: 'Question', timestamp: 1, status: 'sent' },
          { id: 'e1', role: 'companion', content: 'Original reply', timestamp: 2, status: 'complete' },
        ],
        createdAt: 1,
        lastMessageAt: Date.now(),
        title: 'Question',
        topicTags: [],
        archived: false,
      }],
    });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.regenerateReply({ companionId: 'e1' });
      await Promise.resolve();
      await Promise.resolve();
    });
    let outcome: unknown;
    await act(async () => {
      hook!.stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('error');
    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages).toHaveLength(2);
    expect(messages.find((message) => message.id === 'e1')).toMatchObject({
      content: 'Original reply',
      status: 'complete',
      interrupted: false,
    });
  });
});

describe('useCompanionChat prompt payload length', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('sends a 2001-4000 character current message without the default prompt clip', async () => {
    const message = 'a'.repeat(3500);
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"I hear you."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.sendMessage(message);
    });

    const payload = sentCompanionPayload();
    const currentMessage = payload.messages[payload.messages.length - 1];
    expect(currentMessage).toMatchObject({
      role: 'user',
      content: message,
    });
    expect(currentMessage.content).toHaveLength(3500);
  });

  it('caps the direct current-message payload at 4000 instead of the default prompt clip', async () => {
    const maxLength = 4000;
    const message = 'b'.repeat(maxLength + 1);
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"I hear you."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.sendMessage(message);
    });

    const payload = sentCompanionPayload();
    const currentMessage = payload.messages[payload.messages.length - 1];
    expect(currentMessage).toMatchObject({
      role: 'user',
      content: message.slice(0, maxLength),
    });
    expect(currentMessage.content).toHaveLength(maxLength);
  });
});

describe('useCompanionChat fallback streaming', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('commits a full non-streaming response and ends request state without a synthetic reveal', async () => {
    const fullResponse =
      'Here is the complete study-series answer with a finished ending that should remain visible.';

    mockFetch
      .mockResolvedValueOnce(streamingRejectedResponse())
      .mockResolvedValueOnce(jsonResponse({
        content: fullResponse,
        suggestions: ['Start the study'],
      }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.sendMessage('Can you make this a longer study series?');
    });

    const companion = useCompanionChatStore
      .getState()
      .conversations[0]
      .messages.find((message) => message.role === 'companion');

    expect(companion).toMatchObject({
      status: 'complete',
      content: fullResponse,
      suggestions: ['Start the study'],
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(hook!.isStreaming).toBe(false);
  });

  it('uses Expo fetch streaming without the legacy React Native textStreaming option', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Hel',
      'lo"}\n\n',
      'data: {"t":" world"}\r\n\r\n',
      'data: {"d":true,"s":["Keep going"]}\n\n',
    ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    await act(async () => {
      await hook!.sendMessage('Stream this with Expo fetch');
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe('https://api.example.test/api/companion/chat');
    expect(mockFetch.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({ Accept: 'text/event-stream' }),
    });
    expect(mockFetch.mock.calls[0][1]).not.toHaveProperty('reactNative');

    const companion = useCompanionChatStore
      .getState()
      .conversations[0]
      .messages.find((message) => message.role === 'companion');

    expect(companion).toMatchObject({
      status: 'complete',
      content: 'Hello world',
      suggestions: ['Keep going'],
    });
  });
});


describe('conversation-scoped streaming (WR-09)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  function deferredStream(chunks: string[]) {
    let releaseNext!: () => void;
    const gate = new Promise<void>((resolve) => { releaseNext = resolve; });
    const encoder = new TextEncoder();
    const queue = [...chunks];
    const reader = {
      read: jest.fn(async () => {
        const chunk = queue.shift();
        if (chunk === undefined) return { done: true, value: undefined };
        if (queue.length === 0) {
          // Hold the final chunk until the test releases it.
          await gate;
        }
        return { done: false, value: encoder.encode(chunk) };
      }),
      releaseLock: jest.fn(),
    };
    return {
      response: { ok: true, body: { getReader: () => reader } },
      release: () => releaseNext(),
    };
  }

  it('lands the reply in its own conversation after a mid-stream switch and unblocks the new one', async () => {
    const stream = deferredStream([
      'data: {"t":"The answer"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]);
    mockFetch
      .mockResolvedValueOnce(stream.response as any)
      .mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Second answer"}\n\n',
        'data: {"d":true,"s":[]}\n\n',
      ]) as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    let rerender: () => void = () => {};
    await act(async () => {
      const tree = createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      rerender = () => tree.update(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let firstSend!: Promise<unknown>;
    await act(async () => {
      firstSend = hook!.sendMessage('first question');
      await wait(10);
    });
    const originalConversationId = useCompanionChatStore.getState().activeConversationId!;
    expect(hook!.isStreaming).toBe(true);

    // Switch to a new conversation mid-stream.
    act(() => {
      useCompanionChatStore.getState().startNewConversation();
    });
    act(() => { rerender(); });
    // (c) the streaming indicator reflects the now-active conversation
    expect(hook!.isStreaming).toBe(false);

    // (d) sending in the new conversation is allowed while the old streams
    let secondSend!: Promise<unknown>;
    await act(async () => {
      secondSend = hook!.sendMessage('second question');
      await wait(10);
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // Release the first stream and let both settle.
    await act(async () => {
      stream.release();
      await firstSend;
      await secondSend;
      await wait(10);
    });

    // (a) the original conversation received its full reply
    const conversations = useCompanionChatStore.getState().conversations;
    const original = conversations.find((c) => c.id === originalConversationId);
    const originalReply = (original?.messages ?? []).find((m) => m.role === 'companion');
    expect(originalReply?.status).toBe('complete');
    expect(originalReply?.content).toBe('The answer');

    // (b) the new conversation holds only its own exchange
    const active = conversations.find((c) => c.id === useCompanionChatStore.getState().activeConversationId);
    const activeReply = (active?.messages ?? []).find((m) => m.role === 'companion');
    expect(activeReply?.content).toBe('Second answer');
  });

  it('stopGeneration aborts the visible conversation, not a background stream', async () => {
    const stream = deferredStream([
      'data: {"t":"Background text"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]);
    mockFetch.mockResolvedValueOnce(stream.response as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    let rerender: () => void = () => {};
    await act(async () => {
      const tree = createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      rerender = () => tree.update(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let firstSend!: Promise<unknown>;
    await act(async () => {
      firstSend = hook!.sendMessage('background question');
      await wait(10);
    });
    const originalConversationId = useCompanionChatStore.getState().activeConversationId!;

    act(() => {
      useCompanionChatStore.getState().startNewConversation();
    });
    act(() => { rerender(); });

    // (e) Stop while viewing the new conversation must not abort the old stream.
    act(() => { hook!.stopGeneration(); });
    await act(async () => {
      stream.release();
      await firstSend;
      await wait(10);
    });

    const original = useCompanionChatStore.getState().conversations
      .find((c) => c.id === originalConversationId);
    const reply = (original?.messages ?? []).find((m) => m.role === 'companion');
    expect(reply?.status).toBe('complete');
    expect(reply?.content).toBe('Background text');
  });
});


describe('active request cancellation', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('removes an explicitly stopped empty pending reply without showing a failure row', async () => {
    const stream = heldOpenStream();
    mockFetch.mockResolvedValueOnce(stream.response as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.sendMessage('Stop this pending read');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hook!.isStreaming).toBe(true);

    let outcome: unknown;
    await act(async () => {
      hook!.stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('error');
    expect(hook!.isStreaming).toBe(false);
    expect(stream.reader.cancel).toHaveBeenCalledTimes(1);
    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages.filter((message) => message.role === 'user')).toHaveLength(1);
    expect(messages.filter((message) => message.role === 'companion')).toHaveLength(0);
    expect(hook!.error).toBeNull();
  });

  it('keeps partial text retryable after an explicit Stop', async () => {
    const stream = heldOpenStream('data: {"t":"A partial reply"}\n\n');
    mockFetch.mockResolvedValueOnce(stream.response as any);

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.sendMessage('Stop after text arrives');
      await wait(10);
    });

    let outcome: unknown;
    await act(async () => {
      hook!.stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('sent');
    const stoppedReply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(stoppedReply).toMatchObject({
      content: 'A partial reply',
      status: 'error',
      interrupted: true,
    });
    expect(stoppedReply?.errorCopy).toBeUndefined();

    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"A complete retry"}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));
    await act(async () => {
      outcome = await hook!.regenerateReply({ companionId: stoppedReply!.id });
    });

    expect(outcome).toBe('sent');
    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages.filter((message) => message.role === 'user')).toHaveLength(1);
    expect(messages.find((message) => message.id === stoppedReply!.id)).toMatchObject({
      content: 'A complete retry',
      status: 'complete',
      interrupted: false,
    });
  });

  it('keeps a real failure as a retryable error row', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('Let the request fail');
    });

    expect(outcome).toBe('error');
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(reply?.content).toBeTruthy();
    expect(hook!.error).toBeTruthy();
  });

  it('settles a stop while the non-streaming response body remains pending', async () => {
    let releaseBody!: () => void;
    const json = jest.fn(() => new Promise((resolve) => {
      releaseBody = () => resolve({ content: 'Too late', suggestions: [] });
    }));
    mockFetch
      .mockResolvedValueOnce(streamingRejectedResponse())
      .mockResolvedValueOnce({ ok: true, json });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = hook!.sendMessage('Stop while reading JSON');
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(json).toHaveBeenCalledTimes(1);
    expect(hook!.isStreaming).toBe(true);

    let outcome: unknown;
    await act(async () => {
      hook!.stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('error');
    expect(hook!.isStreaming).toBe(false);
    releaseBody();
    await act(async () => { await Promise.resolve(); });
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(reply).toBeUndefined();
  });

  it('cancels the owned reader when a stream read fails', async () => {
    const reader = {
      read: jest.fn(() => Promise.reject(new Error('Reader failed'))),
      cancel: jest.fn(() => new Promise<void>(() => {})),
      releaseLock: jest.fn(),
    };
    mockFetch.mockResolvedValueOnce({ ok: true, body: { getReader: () => reader } });

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('Fail this read');
    });

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(reader.cancel).toHaveBeenCalledTimes(1);
    expect(hook!.isStreaming).toBe(false);
  });
});


describe('server error events never trigger the non-streaming fallback (P0-3)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('ends on a server error event without waiting for stream EOF or reader cancellation', async () => {
    const stream = heldOpenStream(
      'data: {"error":"The companion is over capacity right now."}\n\n',
    );
    mockFetch
      .mockResolvedValueOnce(stream.response as any)
      .mockResolvedValueOnce(jsonResponse({ content: 'Billed twice!', suggestions: [] }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
    });

    expect(outcome).toBe('error');
    expect(hook!.isStreaming).toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(stream.reader.cancel).toHaveBeenCalledTimes(1);
    expect(stream.reader.read).toHaveBeenCalledTimes(1);
  });

  it('surfaces a server {error} event with no partial text as a retryable error without a second request', async () => {
    mockFetch
      .mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"error":"The companion is over capacity right now."}\n\n',
      ]))
      // A fallback would consume this; it must never be requested.
      .mockResolvedValueOnce(jsonResponse({ content: 'Billed twice!', suggestions: [] }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
      await wait(100);
    });

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1); // no duplicate billed request
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(reply?.content).toBe(COMPANION_ERROR_CAPACITY);
    expect(hook!.error).toBe(COMPANION_ERROR_CAPACITY);
  });

  it('keeps partial text when a server {error} event arrives mid-stream', async () => {
    mockFetch
      .mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Partial thought"}\n\n',
        'data: {"error":"Model overloaded"}\n\n',
      ]))
      .mockResolvedValueOnce(jsonResponse({ content: 'Rewound answer', suggestions: [] }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
      await wait(100);
    });

    expect(outcome).toBe('cut');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(reply?.interrupted).toBe(true);
    expect(reply?.content).toBe('Partial thought'); // never rewound
    expect(reply?.errorCopy).toBe(COMPANION_ERROR_CAPACITY);
    expect(hook!.error).toMatch(/incomplete/i);
  });

  it('keeps a durable interruption marker when the stream ends without done', async () => {
    mockFetch
      .mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Half an answer"}\n\n',
        // stream closes cleanly with no `d` event
      ]))
      .mockResolvedValueOnce(jsonResponse({ content: 'Full rewound answer', suggestions: [] }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
      await wait(100);
    });

    expect(outcome).toBe('cut');
    expect(mockFetch).toHaveBeenCalledTimes(1); // no fallback re-request
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(reply?.interrupted).toBe(true);
    expect(reply?.content).toBe('Half an answer');
    expect(reply?.errorCopy).toBe(COMPANION_ERROR_CONNECTION);
    expect(hook!.error).toMatch(/incomplete/i);
  });

  it('surfaces an accepted response without a reader and permits an explicit retry', async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true, body: undefined })
      .mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Retried answer"}\n\n',
        'data: {"d":true,"s":[]}\n\n',
      ]));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
    });

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const failedReply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    expect(failedReply?.status).toBe('error');

    await act(async () => {
      outcome = await hook!.regenerateReply({ companionId: failedReply!.id });
    });

    expect(outcome).toBe('sent');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
    expect(messages.filter((message) => message.role === 'user')).toHaveLength(1);
    expect(messages.find((message) => message.id === failedReply!.id)).toMatchObject({
      status: 'complete',
      content: 'Retried answer',
    });
  });

  it('surfaces accepted EOF without done and never starts a fallback request', async () => {
    mockFetch
      .mockResolvedValueOnce(streamingResponseWithoutDone())
      .mockResolvedValueOnce(jsonResponse({ content: 'Duplicate answer', suggestions: [] }));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
    });

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((message) => message.role === 'companion');
    expect(reply?.status).toBe('error');
  });
});

describe('network-drop resilience (WR-11)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  function streamThatDropsAfter(chunks: string[]) {
    const encoder = new TextEncoder();
    const queue = [...chunks];
    const reader = {
      read: jest.fn(async () => {
        const chunk = queue.shift();
        if (chunk === undefined) throw new Error('Network request failed');
        return { done: false, value: encoder.encode(chunk) };
      }),
      releaseLock: jest.fn(),
    };
    return { ok: true, body: { getReader: () => reader } };
  }

  it('keeps the partial answer when the connection drops mid-stream', async () => {
    mockFetch
      .mockResolvedValueOnce(streamThatDropsAfter(['data: {"t":"Partial answer"}\n\n']) as any)
      .mockRejectedValueOnce(new Error('Network request failed'));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
      await wait(400);
    });

    const conv = useCompanionChatStore.getState().conversations[0];
    const reply = (conv?.messages ?? []).find((m) => m.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(reply?.interrupted).toBe(true);
    expect(reply?.content).toBe('Partial answer');
    expect(reply?.errorCopy).toBe(COMPANION_ERROR_CONNECTION);
    expect(outcome).toBe('cut');
    expect(hook!.error).toMatch(/incomplete/i);
    expect(hook!.error).not.toMatch(/Something went wrong/);
  });

  it('shows a connectivity-aware error when nothing streamed', async () => {
    mockFetch
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockRejectedValueOnce(new Error('Network request failed'));

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage('question');
      await wait(400);
    });

    const conv = useCompanionChatStore.getState().conversations[0];
    const reply = (conv?.messages ?? []).find((m) => m.role === 'companion');
    expect(reply?.status).toBe('error');
    expect(outcome).toBe('error');
    // Copy comes from analyzeNetworkError, not the old canned string.
    expect(reply?.content).not.toBe('Something went wrong. Tap to retry.');
    expect(reply?.content).toBeTruthy();
  });
});

describe('foreground resume reconciliation', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  it('marks a reply stuck in streaming as an interrupted error and keeps its partial text', async () => {
    // The jest preset mocks AppState.addEventListener as a jest.fn.
    const addEventListener = AppState.addEventListener as unknown as jest.Mock;
    const listenerCallsBefore = addEventListener.mock.calls.length;

    await act(async () => {
      createTestRenderer(<HookHarness onReady={() => {}} />);
      await Promise.resolve();
    });

    // The hook registers exactly one AppState 'change' listener on mount.
    const changeListeners = addEventListener.mock.calls
      .slice(listenerCallsBefore)
      .filter(([event]: [string]) => event === 'change')
      .map(([, listener]: [string, (status: string) => void]) => listener);
    expect(changeListeners).toHaveLength(1);

    // A reply that died mid-stream while the app was suspended.
    act(() => {
      const store = useCompanionChatStore.getState();
      store.addMessage({ id: 'user-1', role: 'user', content: 'Tell me about Elijah', timestamp: 1, status: 'sent' });
      store.addMessage({ id: 'companion-1', role: 'companion', content: 'Elijah heard a gentle whisper', timestamp: 2, status: 'streaming' });
    });

    act(() => {
      changeListeners[0]('active');
    });

    const reply = useCompanionChatStore
      .getState()
      .conversations[0]
      ?.messages.find((m) => m.id === 'companion-1');
    expect(reply).toMatchObject({
      status: 'error',
      interrupted: true,
      content: 'Elijah heard a gentle whisper',
    });
    expect(reply?.errorCopy).toBeUndefined();
  });

  it('preserves a short suspension and aborts a request after the existing stall budget', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-13T12:00:00.000Z'));
    const stream = heldOpenStream();
    mockFetch.mockResolvedValueOnce(stream.response as any);
    const addEventListener = AppState.addEventListener as unknown as jest.Mock;
    const listenerCallsBefore = addEventListener.mock.calls.length;

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    try {
      await act(async () => {
        createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
        await Promise.resolve();
      });
      const changeListener = addEventListener.mock.calls
        .slice(listenerCallsBefore)
        .find(([event]: [string]) => event === 'change')?.[1] as (status: string) => void;

      let pending!: Promise<unknown>;
      await act(async () => {
        pending = hook!.sendMessage('Keep this alive briefly');
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(hook!.isStreaming).toBe(true);

      act(() => {
        changeListener('background');
        jest.setSystemTime(new Date('2026-09-13T12:00:29.999Z'));
        changeListener('active');
      });
      expect(hook!.isStreaming).toBe(true);
      expect(stream.reader.cancel).not.toHaveBeenCalled();

      let outcome: unknown;
      await act(async () => {
        jest.setSystemTime(new Date('2026-09-13T12:00:30.000Z'));
        changeListener('active');
        outcome = await pending;
      });

      expect(outcome).toBe('error');
      expect(hook!.isStreaming).toBe(false);
      expect(stream.reader.cancel).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('settles foreground expiry while a budget response body remains pending', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-13T12:00:00.000Z'));
    let releaseBody!: () => void;
    const text = jest.fn(() => new Promise<string>((resolve) => {
      releaseBody = () => resolve(JSON.stringify({
        error: { code: 'SPEND_CAP_REACHED', retryAfter: 60 },
      }));
    }));
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: () => '60' },
      text,
    });
    const addEventListener = AppState.addEventListener as unknown as jest.Mock;
    const listenerCallsBefore = addEventListener.mock.calls.length;

    let hook: ReturnType<typeof useCompanionChat> | null = null;
    try {
      await act(async () => {
        createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
        await Promise.resolve();
      });
      const changeListener = addEventListener.mock.calls
        .slice(listenerCallsBefore)
        .find(([event]: [string]) => event === 'change')?.[1] as (status: string) => void;

      let pending!: Promise<unknown>;
      await act(async () => {
        pending = hook!.sendMessage('Wait on the budget body');
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(text).toHaveBeenCalledTimes(1);

      let outcome: unknown;
      await act(async () => {
        jest.setSystemTime(new Date('2026-09-13T12:00:30.000Z'));
        changeListener('active');
        outcome = await pending;
      });

      expect(outcome).toBe('error');
      expect(hook!.isStreaming).toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      releaseBody();
      await act(async () => { await Promise.resolve(); });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('a reply cut off because the reader left the app', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => { useCompanionChatStore.getState().clearAllConversations(); });
  });

  const answer = (text: string) => streamingResponseFromChunks([
    `data: {"t":"${text}"}\n\n`,
    'data: {"d":true}\n\n',
  ]) as any;

  /** A stream that gives one part, then drops when told to. */
  function droppable(part: string) {
    let drop!: () => void;
    let sent = false;
    const read = jest.fn(() => {
      if (!sent && part) {
        sent = true;
        return Promise.resolve({ done: false, value: new TextEncoder().encode(`data: {"t":"${part}"}\n\n`) });
      }
      return new Promise((_, reject) => { drop = () => reject(new Error('The network connection was lost.')); });
    });
    return {
      response: { ok: true, body: { getReader: () => ({ read, cancel: jest.fn(async () => {}), releaseLock: jest.fn() }) } } as any,
      drop: () => drop(),
    };
  }

  async function start(text: string, part = 'Half an ans') {
    const cut = droppable(part);
    mockFetch.mockResolvedValueOnce(cut.response);
    const addEventListener = AppState.addEventListener as unknown as jest.Mock;
    const before = addEventListener.mock.calls.length;
    let hook!: ReturnType<typeof useCompanionChat>;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });
    const appState = addEventListener.mock.calls.slice(before)
      .find(([event]: [string]) => event === 'change')?.[1] as (status: string) => void;
    let outcome!: Promise<unknown>;
    await act(async () => {
      outcome = hook.sendMessage(text);
      await wait(60);
    });
    const go = (step: () => void) => act(async () => { step(); await wait(60); });
    return {
      hook: () => hook,
      outcome: () => outcome,
      drop: () => go(cut.drop),
      leave: () => go(() => appState('background')),
      comeBack: () => go(() => appState('active')),
    };
  }
  const replies = () => (useCompanionChatStore.getState().conversations[0]?.messages ?? [])
    .filter((message) => message.role === 'companion');

  it('asks again on return, in the same place, as one turn', async () => {
    const chat = await start('Tell me about Elijah');
    await chat.leave();
    await chat.drop();
    // Nothing is asked while the app is away.
    expect(mockFetch).toHaveBeenCalledTimes(1);

    mockFetch.mockResolvedValueOnce(answer('A whole answer'));
    await chat.comeBack();
    expect(await chat.outcome()).toBe('sent');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(replies()).toHaveLength(1);
    expect(replies()[0]).toMatchObject({ content: 'A whole answer', status: 'complete' });
    expect(sentCompanionPayload(1).messages.filter((message) => message.role === 'user')).toHaveLength(1);
    expect(chat.hook().error).toBeNull();
  });

  it('gives back the part that arrived when the second try fails, and tries no more', async () => {
    const chat = await start('Tell me about Elijah');
    await chat.leave();
    await chat.drop();
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));
    await chat.comeBack();
    expect(await chat.outcome()).toBe('cut');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(replies()[0]).toMatchObject({ content: 'Half an ans', status: 'error', interrupted: true });
  });

  it('does not ask again when the connection drops with the app in front', async () => {
    const chat = await start('Tell me about Elijah');
    await chat.drop();
    await chat.outcome();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(replies()[0]).toMatchObject({ status: 'error', interrupted: true });
  });

  it('does not ask again for a reply the reader stopped', async () => {
    const chat = await start('Tell me about Elijah');
    await chat.leave();
    await chat.comeBack();
    await act(async () => { chat.hook().stopGeneration(); await wait(60); });
    await chat.outcome();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('leaves the help lines up in a crisis conversation', async () => {
    const chat = await start('I want to kill myself');
    await chat.leave();
    await chat.drop();
    await chat.comeBack();
    await chat.outcome();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(replies()[0].content).toContain('988');
  });

  it('leaves it to Try again once the reader is in another chat', async () => {
    const chat = await start('Tell me about Elijah');
    await chat.leave();
    await chat.drop();
    act(() => { useCompanionChatStore.getState().startNewConversation(); });
    await chat.comeBack();
    await chat.outcome();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('daily AI budget (429 SPEND_CAP_REACHED)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  function rateLimited(code: 'SPEND_CAP_REACHED' | 'RATE_LIMITED', retryAfter: number) {
    return {
      ok: false,
      status: 429,
      headers: {
        get: (name: string) => (name.toLowerCase() === 'retry-after' ? String(retryAfter) : null),
      },
      text: async () =>
        JSON.stringify({
          error: {
            code,
            message: `Try again in ${retryAfter} seconds.`,
            retryAfter,
          },
        }),
    };
  }

  async function sendOnce(text: string) {
    let hook: ReturnType<typeof useCompanionChat> | null = null;
    await act(async () => {
      createTestRenderer(<HookHarness onReady={(next) => { hook = next; }} />);
      await Promise.resolve();
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await hook!.sendMessage(text);
      await wait(150);
    });

    const reply = useCompanionChatStore.getState().conversations[0]
      ?.messages.find((m) => m.role === 'companion');
    return { hook: hook!, outcome, reply };
  }

  it('shows the budget copy with the reset estimate and never retries through the non-streaming endpoint', async () => {
    mockFetch
      .mockResolvedValueOnce(rateLimited('SPEND_CAP_REACHED', 5400))
      // A fallback would consume this; a budget response must never request it.
      .mockResolvedValueOnce(jsonResponse({ content: 'Billed anyway', suggestions: [] }));

    const { hook, outcome, reply } = await sendOnce('question');

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(reply?.status).toBe('error');
    expect(reply?.content).toBe("That’s today’s limit. It resets in about 2 hours.");
    expect(hook.error).toBe("That’s today’s limit. It resets in about 2 hours.");
  });

  it('keeps the existing non-streaming fallback for an ordinary 429', async () => {
    mockFetch
      .mockResolvedValueOnce(rateLimited('RATE_LIMITED', 30))
      .mockResolvedValueOnce(jsonResponse({ content: 'Fallback answer', suggestions: [] }));

    const { outcome, reply } = await sendOnce('question');

    expect(outcome).toBe('sent');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(reply?.status).toBe('complete');
    expect(reply?.content).toBe('Fallback answer');
  });

  it('says with each try whether the journal is shut by then, and holds back the words of its cards', async () => {
    const { useJournalLock } = jest.requireActual('../journal-lock') as typeof import('../journal-lock');
    const { getAuthHeaders } = jest.requireMock('@/lib/api-config') as { getAuthHeaders: jest.Mock };
    const sent = () => mockFetch.mock.calls.map(([, init]) => {
      const { journalLocked, context } = JSON.parse(init.body);
      return [journalLocked, context.recentActions];
    });
    const told = 'done: Prayer request, For my sister';
    const held = 'done: Prayer request';
    useCompanionChatStore.getState().addMessage({
      id: 'card', role: 'companion', content: 'It’s written down.', timestamp: 1, status: 'complete',
      action: { id: 'prayer.add', state: 'done', title: 'Prayer request', detail: 'For my sister' },
    });

    useJournalLock.setState({ enabled: true, opened: true });
    mockFetch
      .mockImplementationOnce(async () => {
        // The app is left while the first try is on its way.
        useJournalLock.setState({ opened: false });
        return rateLimited('RATE_LIMITED', 30);
      })
      .mockResolvedValueOnce(jsonResponse({ content: 'It’s locked.', suggestions: [] }));
    await sendOnce('What did I write?');
    expect(sent()).toEqual([[false, [told]], [true, [held]]]);
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toMatchObject({ stream: false, readsNotes: false });

    mockFetch.mockClear();
    useJournalLock.setState({ opened: true });
    getAuthHeaders.mockImplementationOnce(async () => {
      useJournalLock.setState({ opened: false });
      return { 'Content-Type': 'application/json' };
    });
    mockFetch.mockResolvedValueOnce(rateLimited('SPEND_CAP_REACHED', 600));
    await sendOnce('And now?');
    expect(sent()).toEqual([[true, [held]]]);
    useJournalLock.setState({ enabled: false, opened: false });
  });

  it('shows the budget copy when the non-streaming fallback is the request that hits the budget', async () => {
    mockFetch
      .mockResolvedValueOnce(streamingRejectedResponse())
      .mockResolvedValueOnce(rateLimited('SPEND_CAP_REACHED', 600));

    const { hook, outcome, reply } = await sendOnce('question');

    expect(outcome).toBe('error');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(reply?.status).toBe('error');
    expect(reply?.content).toBe("That’s today’s limit. It resets in about 10 minutes.");
    expect(hook.error).toBe("That’s today’s limit. It resets in about 10 minutes.");
  });
});

describe('a finished reply', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    act(() => {
      useCompanionChatStore.getState().clearAllConversations();
    });
  });

  describe('suggestion chips under a finished reply (COMP-08)', () => {
    const companionReplies = () =>
      useCompanionChatStore.getState().conversations[0]
        ?.messages.filter((message) => message.role === 'companion') ?? [];

    it('shows no chips when the stream sends an explicit empty list', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Romans 8 opens with no condemnation."}\n\n',
        doneFrame({ s: [] }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('What does Romans 8 say?'); });

      expect(hook().suggestions).toEqual([]);
      expect(companionReplies()[0]).toMatchObject({ status: 'complete', suggestions: [] });
    });

    it('keeps which earlier chats a reply looked at, and says the app can show them', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"You were afraid you would freeze."}\n\n',
        doneFrame({ s: [], lb: [{ id: 'conv-sunday', at: 1234 }] }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('I had that interview today'); });

      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toMatchObject({ showsEarlierChats: true, readsNotes: false });
      expect(companionReplies()[0]).toMatchObject({
        status: 'complete',
        earlierChats: [{ conversationId: 'conv-sunday', at: 1234 }],
      });
    });

    it('says what the app can do, and hands over what the reply asks for, once', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Going dark."}\n\n',
        doneFrame({ s: [], a: [{ id: 'look.theme', args: { value: 'dark' }, do: true }] }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('My eyes hurt from the brightness'); });

      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toMatchObject({ appActions: ['look.theme'], context: { recentActions: [] } });
      expect(hook().takeAsked()).toEqual({
        replyId: companionReplies()[0].id, actions: [{ id: 'look.theme', args: { value: 'dark' }, wanted: true }],
      });
      expect(hook().takeAsked()).toBeNull();
    });

    it('keeps what a reply remembered, and a new try takes its place', async () => {
      mockRemember.mockReturnValueOnce(['n1']).mockReturnValueOnce(['n2']);
      const frame = (m: string[]) => streamingResponseFromChunks(['data: {"t":"Ellie. I will remember."}\n\n', doneFrame({ s: [], a: [], m })]);
      mockFetch.mockResolvedValueOnce(frame(['Your daughter is Ellie.'])).mockResolvedValueOnce(frame(['Your girl is Ellie.']));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('My daughter is Ellie'); });
      expect(mockRemember).toHaveBeenLastCalledWith(['Your daughter is Ellie.']);
      expect(companionReplies()[0].remembered).toEqual(['n1']);

      await act(async () => { await hook().regenerateReply({ companionId: companionReplies()[0].id }); });
      expect(mockForget).toHaveBeenLastCalledWith(['n1']);
      expect(companionReplies()[0].remembered).toEqual(['n2']);
    });

    it('leaves the notes of a reply alone when a new try says nothing of them', async () => {
      mockForget.mockClear();
      mockRemember.mockReturnValueOnce(['n1']);
      mockFetch
        .mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"Ellie."}\n\n', doneFrame({ s: [], a: [], m: ['Your daughter is Ellie.'] })]))
        .mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"Ellie!"}\n\n', doneFrame({ s: [] })]));
      const hook = await renderHook();
      await act(async () => { await hook().sendMessage('My daughter is Ellie'); });
      await act(async () => { await hook().regenerateReply({ companionId: companionReplies()[0].id }); });
      expect(mockForget).not.toHaveBeenCalledWith(['n1']);
      expect(companionReplies()[0].remembered).toEqual(['n1']);
    });

    it('remembers nothing from a conversation that named a crisis', async () => {
      mockRemember.mockClear();
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"I am here with you."}\n\n', doneFrame({ s: [], m: ['You want to die.'] })]));
      const hook = await renderHook();
      await act(async () => { await hook().sendMessage('I want to kill myself'); });
      expect(mockRemember).not.toHaveBeenCalled();
      expect(companionReplies()[0].remembered).toBeUndefined();
    });

    it('shows no chips under a refused turn the server replaced with its crisis reply', async () => {
      const crisisReply =
        'Please call or text 988 (Suicide and Crisis Lifeline) or text HOME to 741741 tonight.';
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"I want to"}\n\n',
        doneFrame({ s: [], ct: crisisReply }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('I do not want to be here anymore'); });

      expect(hook().suggestions).toEqual([]);
      expect(companionReplies()[0]).toMatchObject({ content: crisisReply, suggestions: [] });
    });

    it('shows no chips under a crisis answer even when the model sent chips', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"You do not have to carry this alone. "}\n\n',
        'data: {"t":"You can call or text 988 any time, day or night."}\n\n',
        doneFrame({ s: ['How do I apply this?', 'Help me with a prayer'] }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('Everything feels too heavy'); });

      expect(hook().suggestions).toEqual([]);
      expect(companionReplies()[0]?.suggestions).toEqual([]);
    });

    it('keeps the chips the stream sent', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Here is the passage."}\n\n',
        doneFrame({ s: ['Keep going'] }),
      ]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('Show me the passage'); });

      expect(hook().suggestions).toEqual(['Keep going']);
    });

    it('brings the chips back when the reader returns to the conversation', async () => {
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
        'data: {"t":"Here is the passage."}\n\n',
        doneFrame({ s: ['Keep going'] }),
      ]));
      const hook = await renderHook();
      await act(async () => { await hook().sendMessage('Show me the passage'); });
      const first = useCompanionChatStore.getState().activeConversationId!;

      await act(async () => { hook().startNewConversation(); });
      expect(hook().suggestions).toEqual([]);

      await act(async () => { useCompanionChatStore.setState({ activeConversationId: first }); });
      expect(hook().suggestions).toEqual(['Keep going']);
    });

    it('draws different fallback chips for consecutive replies that carry no list', async () => {
      mockFetch
        .mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"First answer."}\n\n', doneFrame({})]))
        .mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"Second answer."}\n\n', doneFrame({})]));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('First question'); });
      const first = hook().suggestions;
      await act(async () => { await hook().sendMessage('Second question'); });
      const second = hook().suggestions;

      for (const chips of [first, second]) {
        expect(chips).toHaveLength(FALLBACK_SUGGESTIONS_PER_REPLY);
        for (const chip of chips) expect(FALLBACK_SUGGESTIONS).toContain(chip);
        expect(chips).not.toContain('How do I apply this?');
      }
      expect(second.filter((chip) => first.includes(chip))).toEqual([]);
      expect(companionReplies().map((reply) => reply.suggestions)).toEqual([first, second]);
    });

    it('shows no chips when the non-streaming reply sends an explicit empty list', async () => {
      mockFetch
        .mockResolvedValueOnce(streamingRejectedResponse())
        .mockResolvedValueOnce(jsonResponse({ content: 'A full answer.', suggestions: [] }));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('Answer without streaming'); });

      expect(hook().suggestions).toEqual([]);
      expect(companionReplies()[0]).toMatchObject({ status: 'complete', suggestions: [] });
    });

    it('draws fallback chips when the non-streaming reply carries no list', async () => {
      mockFetch
        .mockResolvedValueOnce(streamingRejectedResponse())
        .mockResolvedValueOnce(jsonResponse({ content: 'A full answer.' }));
      const hook = await renderHook();

      await act(async () => { await hook().sendMessage('Answer without streaming'); });

      expect(hook().suggestions).toHaveLength(FALLBACK_SUGGESTIONS_PER_REPLY);
      for (const chip of hook().suggestions) expect(FALLBACK_SUGGESTIONS).toContain(chip);
    });

    describe('in place of the server’s fixed trio', () => {
      const TRIO = ['Tell me more', 'How do I apply this?', 'Help me with a prayer'];
      const expectOwnChips = (chips: readonly string[]) => {
        expect(chips).toHaveLength(FALLBACK_SUGGESTIONS_PER_REPLY);
        expect(chips).not.toEqual(TRIO);
        for (const chip of chips) expect(FALLBACK_SUGGESTIONS).toContain(chip);
      };

      it('draws the app’s own chips when the stream sends the trio', async () => {
        mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
          'data: {"t":"An answer that came without its own chips."}\n\n',
          doneFrame({ s: TRIO }),
        ]));
        const hook = await renderHook();

        await act(async () => { await hook().sendMessage('A question'); });

        expectOwnChips(hook().suggestions);
        expect(companionReplies()[0]?.suggestions).toEqual(hook().suggestions);
      });

      it('draws the app’s own chips when the non-streaming reply sends the trio', async () => {
        mockFetch
          .mockResolvedValueOnce(streamingRejectedResponse())
          .mockResolvedValueOnce(jsonResponse({ content: 'A full answer.', suggestions: TRIO }));
        const hook = await renderHook();

        await act(async () => { await hook().sendMessage('Answer without streaming'); });

        expectOwnChips(hook().suggestions);
      });

      it('shows no chips when the trio comes under a crisis answer', async () => {
        mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
          'data: {"t":"You can reach the Lifeline any time by calling or texting 988."}\n\n',
          doneFrame({ s: TRIO }),
        ]));
        const hook = await renderHook();

        await act(async () => { await hook().sendMessage('Everything feels too heavy'); });

        expect(hook().suggestions).toEqual([]);
      });
    });
  });

  describe('the devotional day the companion request names (APP-24)', () => {
    // The clock is pinned to a midday instant and the reads sit on whole
    // local dates, so a run near midnight or on a DST day cannot move them.
    // Only Date is faked: the stream still runs on real timers.
    const MIDDAY = new Date(2026, 9, 14, 12, 0);
    const READ_TODAY = new Date(2026, 9, 14, 8, 0).toISOString();
    const READ_YESTERDAY = new Date(2026, 9, 13, 8, 0).toISOString();

    beforeEach(() => {
      jest.useFakeTimers({
        now: MIDDAY,
        doNotFake: [
          'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
          'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval',
          'clearInterval', 'setTimeout', 'clearTimeout',
        ],
      });
    });
    afterEach(() => jest.useRealTimers());

    const seriesDay = (dayNumber: number, readAt?: string) => ({
      dayNumber,
      title: `Title ${dayNumber}`,
      scriptureReference: `Psalm ${dayNumber}:1`,
      scriptureText: `Verse ${dayNumber}.`,
      bodyText: '',
      isRead: readAt !== undefined,
      readAt,
    });

    async function sentDevotionalDay(devotional: Record<string, unknown>) {
      mockUnfoldState.currentDevotionalId = 'devotional-1';
      mockUnfoldState.devotionals = [{ id: 'devotional-1', title: 'Quiet Path', totalDays: 7, ...devotional }];
      mockFetch.mockResolvedValueOnce(streamingResponseFromChunks(['data: {"t":"Hello."}\n\n', doneFrame({ s: [] })]));
      const hook = await renderHook();
      await act(async () => { await hook().sendMessage('Walk me through today’s reading'); });
      return sentCompanionPayload().context.devotionalDay;
    }

    it('names the day read today, not the next day currentDay moved to', async () => {
      const day = await sentDevotionalDay({
        currentDay: 6,
        days: [seriesDay(4, READ_YESTERDAY), seriesDay(5, READ_TODAY), seriesDay(6)],
      });
      expect(day).toBe(5);
    });

    it('names currentDay when nothing was read today and its day is not on the device', async () => {
      const day = await sentDevotionalDay({
        currentDay: 6,
        days: [seriesDay(5, READ_YESTERDAY)],
      });
      expect(day).toBe(6);
    });
  });
});
