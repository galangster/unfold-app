import React from 'react';
import { Linking } from 'react-native';
import { ABUSE_LINE, CRISIS_LINES, CRISIS_REPLY } from '@/lib/crisis-words';
import { sharesCrisisLine } from '@/lib/companion-suggestions';
import { CrisisLineButtons } from '../CrisisLineButtons';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@/components/ui/Button', () => ({
  Button: (props: { label: string }) => require('react').createElement('MockButton', props),
}));

function buttons(text: string) {
  let tree: any;
  act(() => { tree = renderer.create(<CrisisLineButtons text={text} />); });
  return tree.root.findAllByType('MockButton').map((node: any) => node.props);
}
const labels = (text: string) => buttons(text).map((props: any) => props.label);

describe('CrisisLineButtons', () => {
  beforeEach(() => jest.clearAllMocks());

  it('has a button for every line the crisis reply gives', () => {
    expect(labels(CRISIS_REPLY)).toEqual(['Call 988', 'Text 988', 'Text HOME to 741741', 'Call 1-800-799-7233']);
  });

  it('shows only the lines the reply names', () => {
    expect(labels(CRISIS_LINES)).toEqual(['Call 988', 'Text 988', 'Text HOME to 741741']);
    expect(labels(ABUSE_LINE)).toEqual(['Call 1-800-799-7233']);
    expect(labels('You can reach the Lifeline on 988 tonight.')).toEqual(['Call 988', 'Text 988']);
  });

  it.each(['Call RAINN at 800-656-4673.', 'You can call 1-800-656-HOPE any time.'])(
    'has a button for the sexual assault hotline: %s',
    (text) => {
      const [button, ...rest] = buttons(text);
      expect(button.label).toBe('Call 1-800-656-4673');
      expect(rest).toEqual([]);
      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
      button.onPress();
      expect(openURL).toHaveBeenCalledWith('tel:18006564673');
      expect(sharesCrisisLine(text)).toBe(true);
    },
  );

  it.each(['Call Childhelp at 1-800-422-4453.', 'The number is 1-800-4-A-CHILD.'])(
    'lets a child or teen call or text the child abuse hotline: %s',
    (text) => {
      expect(labels(text)).toEqual(['Call Childhelp', 'Text Childhelp']);
      expect(sharesCrisisLine(text)).toBe(true);
      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
      buttons(text).forEach((props: any) => props.onPress());
      expect(openURL.mock.calls.map(([url]) => url)).toEqual([
        'tel:18004224453', expect.stringMatching(/^sms:18004224453.body=GO$/),
      ]);
    },
  );

  it('has a button for texting a hotline, for someone who cannot speak out loud', () => {
    const text = 'Call 1-800-799-7233, or text START to 88788. Call 800-656-4673, or text HOPE to 64673.';
    expect(labels(text)).toEqual([
      'Call 1-800-799-7233', 'Text START to 88788', 'Call 1-800-656-4673', 'Text HOPE to 64673',
    ]);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    buttons(text).forEach((props: any) => props.onPress());
    expect(openURL.mock.calls.map(([url]) => url)).toEqual([
      'tel:18007997233', expect.stringMatching(/^sms:88788.body=START$/),
      'tel:18006564673', expect.stringMatching(/^sms:64673.body=HOPE$/),
    ]);
  });

  it.each(['Read [Psalm 13] tonight.', 'Vladimir was baptized in 988.', 'Call a friend.', 'Jesus told her to raise a child.', ''])(
    'shows nothing under %p',
    (text) => expect(labels(text)).toEqual([]),
  );

  it('opens each line', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    buttons(CRISIS_REPLY).forEach((props: any) => props.onPress());
    const opened = openURL.mock.calls.map(([url]) => url);
    expect(opened).toEqual(['tel:988', 'sms:988', expect.stringMatching(/^sms:741741.body=HOME$/), 'tel:18007997233']);
  });
});
