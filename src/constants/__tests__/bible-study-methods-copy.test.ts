import { METHOD_INVITES } from '@/lib/method-experience';
import { ALL_METHOD_IDS, BIBLE_STUDY_METHODS } from '../bible-study-methods';

const methods = ALL_METHOD_IDS.map((id) => BIBLE_STUDY_METHODS[id]!);
const sentences = methods.flatMap(({ id, about, steps }) => [about, ...steps].map((text) => [id, text] as const));

describe('what readers are told about the ways to study', () => {
  it('covers the same 32 methods as the pages you go through by touch', () => {
    expect([...ALL_METHOD_IDS].sort()).toEqual(Object.keys(METHOD_INVITES).sort());
    expect(ALL_METHOD_IDS).toHaveLength(32);
  });

  it('gives every method a name of its own that fits at the top of its page', () => {
    expect(new Set(methods.map(({ name }) => name)).size).toBe(32);
    for (const { name } of methods) expect(name.length).toBeLessThanOrEqual(16);
  });

  it.each(sentences)('says it in whole, short sentences (%s: %s)', (_, text) => {
    expect(text).toMatch(/^[A-Z].*[.?]$/);
    expect(text.length).toBeLessThanOrEqual(115);
  });

  it('speaks to the person, not about "the reader", and without a writer’s instructions', () => {
    for (const [, text] of sentences) {
      expect(text).not.toMatch(/—|the reader|this devotional|\b[A-Z]{5,}\b|\bOT\b/);
      expect(text).not.toMatch(/['"]/);
    }
  });

  it('ends "Good for" as a phrase, since the full stop is added there', () => {
    for (const { goodFor } of methods) expect(goodFor).not.toMatch(/[.!?]$|passages passages/);
  });
});
