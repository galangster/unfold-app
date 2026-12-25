import { createRef } from 'react';
import type { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import { ReaderText } from '../ReaderText';

// On device, React Native 0.86's Text is a function component. Jest's preset
// Text is a class, so this file puts a function Text in its place.
jest.mock('react-native/Libraries/Text/Text', () => {
  const { createElement } = jest.requireActual('react');
  function Text({ ref, ...props }: { ref?: unknown }) {
    return createElement('RCTText', { ...props, ref });
  }
  return { __esModule: true, default: Text };
});

it('keeps a caller ref, so the feelings headings can take VoiceOver focus', () => {
  const ref = createRef<Text>();
  // The test renderer hands host refs null unless it is given a node to hand out.
  render(<ReaderText ref={ref}>Weary</ReaderText>, { createNodeMock: () => ({ host: true }) });
  expect(ref.current).toEqual({ host: true });
});
