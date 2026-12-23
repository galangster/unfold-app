import React from 'react';
import { AccessibilityInfo, Linking } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { CrisisResourcesCard } from '../CrisisResourcesCard';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }), isDark: false }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = { duration: () => chain, easing: () => chain, delay: () => chain };
  const easing = () => () => 0;
  return {
    __esModule: true,
    default: { View },
    Easing: { out: easing, in: easing, inOut: easing, cubic: () => 0, bezier: easing },
    FadeIn: chain,
    useReducedMotion: () => false,
  };
});

const SELF_HARM = { selfHarm: true, abuse: false, assault: false };
const ABUSE = { selfHarm: false, abuse: true, assault: false };
const ASSAULT = { selfHarm: false, abuse: false, assault: true };

describe('CrisisResourcesCard', () => {
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  afterEach(() => openURL.mockRestore());

  it('calls 988 and texts HOME to 741741', () => {
    const { getByText } = render(<CrisisResourcesCard crisis={SELF_HARM} />);
    fireEvent.press(getByText('Call or text 988'));
    fireEvent.press(getByText('Text HOME to 741741'));
    expect(openURL.mock.calls).toEqual([['tel:988'], ['sms:741741&body=HOME']]);
  });

  it('shows the domestic violence hotline only for abuse', () => {
    expect(render(<CrisisResourcesCard crisis={SELF_HARM} />).queryByText('Call 1-800-799-7233')).toBeNull();
    const { getByText } = render(<CrisisResourcesCard crisis={ABUSE} />);
    fireEvent.press(getByText('Call 1-800-799-7233'));
    fireEvent.press(getByText('Text START to 88788'));
    expect(openURL.mock.calls).toEqual([['tel:18007997233'], ['sms:88788&body=START']]);
  });

  it('calls and texts the sexual assault hotline only for assault', () => {
    expect(render(<CrisisResourcesCard crisis={ABUSE} />).queryByText('Call 1-800-656-4673')).toBeNull();
    const { getByText } = render(<CrisisResourcesCard crisis={ASSAULT} />);
    fireEvent.press(getByText('Call 1-800-656-4673'));
    fireEvent.press(getByText('Text HOPE to 64673'));
    expect(openURL.mock.calls).toEqual([['tel:18006564673'], ['sms:64673&body=HOPE']]);
  });

  it.each([
    ['their own line first', ASSAULT, ['Call 1-800-656-4673', 'Text HOPE to 64673', 'Call or text 988', 'Text HOME to 741741']],
    ['988 first once they name self-harm', { ...ASSAULT, selfHarm: true }, ['Call or text 988', 'Text HOME to 741741', 'Call 1-800-656-4673', 'Text HOPE to 64673']],
  ])('puts %s', (_, crisis, labels) => {
    const { getAllByText } = render(<CrisisResourcesCard crisis={crisis} />);
    expect(getAllByText(/^(?:Call|Text) /).map((node) => node.props.children)).toEqual(labels);
  });

  it('names each group of lines only when there are several', () => {
    expect(render(<CrisisResourcesCard crisis={SELF_HARM} />).queryByText('Crisis lines')).toBeNull();
    const { getByText } = render(<CrisisResourcesCard crisis={ASSAULT} />);
    getByText('Sexual assault hotline');
    getByText('Crisis lines');
  });

  it('tells a screen reader about a line that joins later', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const { rerender } = render(<CrisisResourcesCard crisis={SELF_HARM} />);
    rerender(<CrisisResourcesCard crisis={{ ...SELF_HARM }} />);
    expect(announce).toHaveBeenCalledTimes(1);
    rerender(<CrisisResourcesCard crisis={{ ...SELF_HARM, assault: true }} />);
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining('1-800-656-4673'));
    announce.mockRestore();
  });

  it('tells a screen reader that help is below', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    render(<CrisisResourcesCard crisis={SELF_HARM} />);
    expect(announce).toHaveBeenCalledWith(expect.stringContaining('988'));
    announce.mockRestore();
  });
});
