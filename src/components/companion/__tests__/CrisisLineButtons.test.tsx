import React from 'react';
import { Linking } from 'react-native';
import { ABUSE_LINE, CRISIS_LINES, CRISIS_REPLY } from '@/lib/crisis-words';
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
  it('has a button for every line the crisis reply gives', () => {
    expect(labels(CRISIS_REPLY)).toEqual(['Call 988', 'Text 988', 'Text HOME to 741741', 'Call 1-800-799-7233']);
  });

  it('shows only the lines the reply names', () => {
    expect(labels(CRISIS_LINES)).toEqual(['Call 988', 'Text 988', 'Text HOME to 741741']);
    expect(labels(ABUSE_LINE)).toEqual(['Call 1-800-799-7233']);
    expect(labels('You can reach the Lifeline on 988 tonight.')).toEqual(['Call 988', 'Text 988']);
  });

  it.each(['Read [Psalm 13] tonight.', 'Vladimir was baptized in 988.', 'Call a friend.', ''])(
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
