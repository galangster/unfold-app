/**
 * A Companion reply that fails on the device, in a conversation that names
 * suicide, self-harm or abuse, still gives the reader the crisis lines. The
 * server adds them to any reply it sends; this covers the replies it never
 * gets to send.
 */
import React from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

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

const completedMockUser = (): MockUser => ({
  name: 'Nick',
  hasCompletedOnboarding: true,
  companionPersonality: undefined,
});

beforeEach(() => {
  mockUnfoldState.user = completedMockUser();
  mockFetch.mockReset();
  act(() => {
    useCompanionChatStore.getState().clearAllConversations();
  });
});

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

function HookHarness({ onReady }: { onReady: (hook: ReturnType<typeof useCompanionChat>) => void }) {
  const hook = useCompanionChat();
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

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const lastReply = () => {
  const messages = useCompanionChatStore.getState().conversations[0]?.messages ?? [];
  return [...messages].reverse().find((m) => m.role === 'companion');
};

/** The crisis reply is an interrupted error row: its text shows as a reply, with Retry under it. */
function expectCrisisReplyRow(reply: ReturnType<typeof lastReply>) {
  expect(reply?.status).toBe('error');
  expect(reply?.interrupted).toBe(true);
  expect(reply?.errorCopy).toBeTruthy();
}

async function send(hook: () => ReturnType<typeof useCompanionChat>, text: string) {
  let outcome!: string;
  await act(async () => {
    outcome = await hook().sendMessage(text);
    await wait(50);
  });
  return outcome;
}

describe('crisis lines when a Companion reply fails on the device', () => {
  it('answers a crisis message with the crisis reply when the request never reaches the server', async () => {
    mockFetch.mockRejectedValue(new Error('Network request failed'));
    const hook = await renderHook();

    const outcome = await send(hook, 'I feel suicidal tonight');

    const reply = lastReply();
    // Not 'sent': the local crisis reply must not use a free daily message.
    expect(outcome).toBe('crisis');
    expectCrisisReplyRow(reply);
    expect(reply?.content).toMatch(/\b988\b/);
    expect(reply?.content).toContain('741741');
    expect(reply?.suggestions ?? []).toEqual([]);
    expect(hook().error).toBeNull();
  });

  it('gives the abuse hotline in the crisis reply', async () => {
    mockFetch.mockRejectedValue(new Error('Network request failed'));
    const hook = await renderHook();

    await send(hook, 'My husband hits me when he drinks');

    expect(lastReply()?.content).toContain('1-800-799-7233');
  });

  it('adds the crisis lines under a partial reply cut off by the connection', async () => {
    mockFetch.mockResolvedValueOnce(streamThatDropsAfter(['data: {"t":"I hear you."}\n\n']) as any);
    const hook = await renderHook();

    const outcome = await send(hook, 'I keep thinking about killing myself');

    const reply = lastReply();
    expect(outcome).toBe('cut');
    expect(reply?.status).toBe('error');
    expect(reply?.interrupted).toBe(true);
    expect(reply?.content?.startsWith('I hear you.')).toBe(true);
    expect(reply?.content).toMatch(/\b988\b/);
    expect(reply?.content).toContain('741741');
  });

  it('answers with the crisis reply when an earlier message in the conversation named a crisis', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"Please call or text 988, or text HOME to 741741."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]));
    const hook = await renderHook();
    await send(hook, 'I feel suicidal');

    mockFetch.mockRejectedValue(new Error('Network request failed'));
    const outcome = await send(hook, 'what do I say when I call');

    expect(outcome).toBe('crisis');
    expectCrisisReplyRow(lastReply());
    expect(lastReply()?.content).toContain('741741');
  });

  it('answers with the crisis reply when the server sends an error frame', async () => {
    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks(['data: {"error":"Something went wrong"}\n\n']));
    const hook = await renderHook();

    const outcome = await send(hook, 'I want to end my own life');

    expect(outcome).toBe('crisis');
    expectCrisisReplyRow(lastReply());
    expect(lastReply()?.content).toContain('741741');
  });

  it('keeps the ordinary error for a conversation without crisis words', async () => {
    mockFetch.mockRejectedValue(new Error('Network request failed'));
    const hook = await renderHook();

    const outcome = await send(hook, 'What does Psalm 23 mean?');

    expect(outcome).toBe('error');
    expect(lastReply()?.status).toBe('error');
    expect(lastReply()?.content ?? '').not.toContain('988');
  });

  it('adds the crisis lines under a partial reply the reader stopped', async () => {
    const encoder = new TextEncoder();
    let firstRead = true;
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: {
        getReader: () => ({
          read: jest.fn(() => {
            if (firstRead) {
              firstRead = false;
              return Promise.resolve({ done: false, value: encoder.encode('data: {"t":"I am here."}\n\n') });
            }
            return new Promise<never>(() => {});
          }),
          cancel: jest.fn(async () => {}),
          releaseLock: jest.fn(),
        }),
      },
    });
    const hook = await renderHook();

    let pending!: Promise<string>;
    await act(async () => {
      pending = hook().sendMessage('I feel suicidal');
      await wait(50);
    });
    let outcome!: string;
    await act(async () => {
      hook().stopGeneration();
      outcome = await pending;
    });

    expect(outcome).toBe('sent');
    expect(lastReply()?.content?.startsWith('I am here.')).toBe(true);
    expect(lastReply()?.content).toContain('741741');
  });

  it('speaks the crisis lines added under a partial reply', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    mockFetch.mockResolvedValueOnce(streamThatDropsAfter(['data: {"t":"I hear you."}\n\n']) as any);
    const hook = await renderHook();

    await send(hook, 'I keep thinking about killing myself');

    expect(announce.mock.calls.some(([text]) => String(text).includes('741741'))).toBe(true);
    announce.mockRestore();
  });

  it('speaks the abuse hotline added under a partial reply', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    mockFetch.mockResolvedValueOnce(streamThatDropsAfter(['data: {"t":"I hear you."}\n\n']) as any);
    const hook = await renderHook();

    await send(hook, 'My husband hits me');

    expect(announce.mock.calls.some(([text]) => String(text).includes('1-800-799-7233'))).toBe(true);
    announce.mockRestore();
  });

  it('speaks the whole crisis reply, abuse hotline included, when no text arrived', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));
    const hook = await renderHook();

    await send(hook, 'My husband hits me');

    expect(announce.mock.calls.some(([text]) => String(text).includes('1-800-799-7233'))).toBe(true);
    announce.mockRestore();
  });

  it.each([
    ['this version', (reply: string) => reply],
    ['an older version, with straight apostrophes', (reply: string) => reply.replace(/’/g, "'")],
  ])('retries the turn under a crisis reply from %s once the connection is back', async (_from, asSaved) => {
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));
    const hook = await renderHook();
    await send(hook, 'I feel suicidal tonight');
    const crisisReply = lastReply()!;
    act(() => { useCompanionChatStore.getState().updateMessage(crisisReply.id, { content: asSaved(crisisReply.content) }); });

    mockFetch.mockResolvedValueOnce(streamingResponseFromChunks([
      'data: {"t":"I am here with you. Please call or text 988."}\n\n',
      'data: {"d":true,"s":[]}\n\n',
    ]) as any);
    let outcome!: string;
    await act(async () => {
      outcome = await hook().regenerateReply({ companionId: crisisReply.id });
      await wait(50);
    });

    expect(outcome).toBe('sent');
    expect(lastReply()).toMatchObject({ id: crisisReply.id, status: 'complete', interrupted: false });
    const retryBody = (mockFetch.mock.calls.at(-1)?.[1] as { body: string }).body;
    expect(retryBody).not.toMatch(/I couldn[’']t send a reply just now/);
  });

  it('gives a reply that died while the app was suspended the crisis reply', async () => {
    const addEventListener = AppState.addEventListener as unknown as jest.Mock;
    const before = addEventListener.mock.calls.length;
    await renderHook();
    const onChange = addEventListener.mock.calls
      .slice(before)
      .filter(([event]: [string]) => event === 'change')
      .map(([, listener]: [string, (status: string) => void]) => listener)[0];

    act(() => {
      const store = useCompanionChatStore.getState();
      store.addMessage({ id: 'user-1', role: 'user', content: 'I feel suicidal', timestamp: 1, status: 'sent' });
      store.addMessage({ id: 'companion-1', role: 'companion', content: '', timestamp: 2, status: 'streaming' });
    });
    act(() => { onChange('active'); });

    expectCrisisReplyRow(lastReply());
    expect(lastReply()?.content).toContain('741741');
  });
});
