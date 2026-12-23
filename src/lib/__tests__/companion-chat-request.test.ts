import type { CompanionMessage } from '../companion-chat-store';
import { COMPANION_MESSAGE_MAX_CHARS } from '../companion-limits';
import {
  buildCompanionRequestMessages,
  nearestPrecedingUserMessage,
  shouldEnqueueCompanionMessage,
} from '../companion-chat-request';

function message(
  id: string,
  role: CompanionMessage['role'],
  status: CompanionMessage['status'],
  content = id,
): CompanionMessage {
  return { id, role, status, content, timestamp: 1 };
}

const sanitize = (value: string, maxLength = 2000) => value.slice(0, maxLength);

describe('buildCompanionRequestMessages', () => {
  it('includes the current user turn once after the optimistic send row is stored', () => {
    const messages = [
      message('u1', 'user', 'sent', 'How should I pray?'),
      message('c1', 'companion', 'streaming', ''),
    ];

    expect(buildCompanionRequestMessages(messages, {
      userText: 'How should I pray?',
      sanitize,
      maxChars: 2000,
    })).toEqual([{ role: 'user', content: 'How should I pray?' }]);
  });

  it('keeps a long current turn once and bounds the complete request', () => {
    const text = 'a'.repeat(3500);
    const messages = Array.from({ length: 80 }, (_, index) =>
      message(`old-${index}`, index % 2 ? 'companion' : 'user', 'complete', `old-${index}`),
    );
    messages.push(message('current', 'user', 'sent', text));
    messages.push(message('reply', 'companion', 'streaming', ''));
    const request = buildCompanionRequestMessages(messages, { userText: text, sanitize, maxChars: 4000 });
    expect(request).toHaveLength(60);
    expect(request.filter((turn) => turn.content.startsWith('aaa'))).toEqual([{ role: 'user', content: text }]);
  });

  it('still sends what the reader said at the start of a thirty-exchange chat', () => {
    const messages = Array.from({ length: 59 }, (_, index) =>
      message(`m${index}`, index % 2 ? 'companion' : 'user', 'complete', index === 0 ? 'My sister is called Wren.' : `m${index}`),
    );
    const request = buildCompanionRequestMessages(messages, { userText: 'What should I say to her?', sanitize, maxChars: 4000 });
    expect(request[0]).toEqual({ role: 'user', content: 'My sister is called Wren.' });
  });

  it('stays inside the 50,000 characters the server accepts when every message is as long as it can be', () => {
    const messages = Array.from({ length: 40 }, (_, index) =>
      message(`m${index}`, index % 2 ? 'companion' : 'user', 'complete', 'b'.repeat(9000)),
    );
    const request = buildCompanionRequestMessages(messages, {
      userText: 'a'.repeat(9000),
      sanitize,
      maxChars: COMPANION_MESSAGE_MAX_CHARS,
    });
    expect(request.reduce((total, turn) => total + turn.content.length, 0)).toBeLessThanOrEqual(50_000);
    // The current message and the 22 before it: the beginning is what goes.
    expect(request).toHaveLength(23);
    expect(request.at(-1)?.content).toBe('a'.repeat(COMPANION_MESSAGE_MAX_CHARS));
  });

  it('includes the part of a stopped reply the reader saw, and never an error message', () => {
    const messages = [
      message('u1', 'user', 'sent', 'Tell me about Hagar'),
      { ...message('c1', 'companion', 'error', 'Hagar was sent away with'), interrupted: true },
      message('u2', 'user', 'sent', 'And her son?'),
      message('c2', 'companion', 'error', 'Unable to reply. Check your connection and try again.'),
      message('u3', 'user', 'sent', 'Hello?'),
      { ...message('c3', 'companion', 'error', ' '), interrupted: true },
      message('u4', 'user', 'sent', 'Go on'),
      message('c4', 'companion', 'streaming', ''),
    ];
    expect(buildCompanionRequestMessages(messages, { userText: 'Go on', sanitize, maxChars: 4000 })).toEqual([
      { role: 'user', content: 'Tell me about Hagar' },
      { role: 'assistant', content: 'Hagar was sent away with' },
      { role: 'user', content: 'And her son?' },
      { role: 'user', content: 'Hello?' },
      { role: 'user', content: 'Go on' },
    ]);
  });

  it('drops the part of a reply that is being asked for again', () => {
    const messages = [
      message('u1', 'user', 'sent', 'Tell me about Hagar'),
      { ...message('c1', 'companion', 'error', 'Hagar was sent away with'), interrupted: true },
    ];
    expect(buildCompanionRequestMessages(messages, {
      userText: 'Tell me about Hagar', rewriteCompanionId: 'c1', sanitize, maxChars: 4000,
    })).toEqual([{ role: 'user', content: 'Tell me about Hagar' }]);
  });

  it('drops later exchanges when rewriting an older error', () => {
    const messages = [
      message('u1', 'user', 'sent', 'Older question'),
      message('e1', 'companion', 'error', 'Failed'),
      message('u2', 'user', 'sent', 'Later question'),
      message('c2', 'companion', 'complete', 'Later reply'),
    ];

    expect(buildCompanionRequestMessages(messages, {
      userText: 'Older question',
      rewriteCompanionId: 'e1',
      sanitize,
      maxChars: 2000,
    })).toEqual([{ role: 'user', content: 'Older question' }]);
  });
});

describe('nearestPrecedingUserMessage', () => {
  it('pairs feedback with the user turn before the rated reply, not the latest user turn', () => {
    const messages = [
      message('u1', 'user', 'sent', 'First'),
      message('c1', 'companion', 'complete', 'Reply one'),
      message('u2', 'user', 'sent', 'Second'),
      message('c2', 'companion', 'complete', 'Reply two'),
    ];

    expect(nearestPrecedingUserMessage(messages, 'c1')?.content).toBe('First');
  });
});

describe('shouldEnqueueCompanionMessage', () => {
  it('skips streaming placeholders and syncs sent user rows plus terminal companion rows', () => {
    expect(shouldEnqueueCompanionMessage(message('c1', 'companion', 'streaming', 'partial'))).toBe(false);
    expect(shouldEnqueueCompanionMessage(message('u1', 'user', 'sent', 'Hello'))).toBe(true);
    expect(shouldEnqueueCompanionMessage(message('c2', 'companion', 'complete', 'Done'))).toBe(true);
    expect(shouldEnqueueCompanionMessage(message('c3', 'companion', 'error', 'Failed'))).toBe(true);
  });
});
