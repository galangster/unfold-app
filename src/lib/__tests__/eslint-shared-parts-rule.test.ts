import { Linter } from 'eslint';

const RULE = 'unfold/shared-parts';
const rule = jest.requireActual('../../../eslint-rules/shared-parts');

function reports(code: string, options: object = {}) {
  return new Linter()
    .verify(code, [
      {
        files: ['**/*.tsx'],
        // The app's own parser: the default one does not count `<Text>` as a use of Text.
        languageOptions: { parser: jest.requireActual('@typescript-eslint/parser'), parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { unfold: { rules: { 'shared-parts': rule } } },
        rules: { [RULE]: ['error', options] },
      },
    ] as Linter.Config[], 'example.tsx')
    .map((message) => (message.fatal ? `FATAL ${message.message}` : message.ruleId));
}

describe('unfold/shared-parts', () => {
  it.each(['Text', 'TextInput', 'TouchableOpacity', 'Pressable', 'ActivityIndicator', 'Switch', 'Modal'])('rejects %s, once for each use', (part) => {
    expect(reports(`import { ${part} } from 'react-native'; export const s = <><${part}>a</${part}><${part} /></>;`)).toEqual([RULE, RULE]);
  });

  it.each([
    ['a part under another name', "import { Text as Words } from 'react-native'; export const s = <Words />;"],
    ['a part from the whole library', "import * as RN from 'react-native'; export const s = <RN.Switch />;"],
    ['a part handed to another function', "import { Modal } from 'react-native'; export const s = createAnimatedComponent(Modal);"],
    ['animated text', "import Animated from 'react-native-reanimated'; export const s = <Animated.Text />;"],
    ['animated text under another name', "import Moving from 'react-native-reanimated'; export const s = <Moving.Text />;"],
    ['a part taken out of the whole library', "import * as RN from 'react-native'; const { Modal, View } = RN; export const s = View;"],
    ['a part looked up by name', "import * as RN from 'react-native'; export const s = RN['Modal'];"],
    ['a part with words inside, once', "import * as RN from 'react-native'; export const s = <RN.Modal>a</RN.Modal>;"],
    ['a part passed on under a cast', "import { Text } from 'react-native'; export const s = wrap(Text as any);"],
    ['a part passed on to other files', "export { Modal } from 'react-native';"],
    ['a touchable from the gesture library', "import { TouchableOpacity } from 'react-native-gesture-handler'; export const s = <TouchableOpacity />;"],
    ['a blur', "import { BlurView } from 'expo-blur'; export const s = <BlurView />;"],
  ])('rejects %s', (_name, code) => {
    expect(reports(code)).toEqual([RULE]);
  });

  it.each([
    ['the shared part', "import { AppText as Text } from '@/components/ui/AppText'; export const s = <Text />;"],
    ['a layout view', "import { View, ScrollView } from 'react-native'; import Animated from 'react-native-reanimated'; export const s = <ScrollView><View /><Animated.View /></ScrollView>;"],
    ['a gesture', "import { Gesture, GestureDetector } from 'react-native-gesture-handler'; export const s = <GestureDetector gesture={Gesture.Pan()} />;"],
    ['the library itself', "import * as RN from 'react-native'; export const s = [RN.TextInput.State, RN.toString()];"],
    ['a type', "import { TextInput } from 'react-native'; export const s = useRef<TextInput>(null);"],
    ['a type built on one', "import { TextInput } from 'react-native'; export interface Field extends TextInput { note: string }"],
    ['asking which field has the keyboard', "import { TextInput } from 'react-native'; export const s = TextInput.State.currentlyFocusedInput();"],
  ])('allows %s', (_name, code) => {
    expect(reports(code)).toEqual([]);
  });

  it('allows a file its own part and nothing else', () => {
    const code = "import { Modal, Text } from 'react-native'; export const s = <Modal><Text /></Modal>;";
    expect(reports(code, { allow: ['Modal'] })).toEqual([RULE]);
  });

  it('pins the files with a part of their own', () => {
    const config = jest.requireActual('../../../eslint.config.js') as { files?: string[]; rules?: Record<string, unknown> }[];
    const own = config.flatMap((entry) => {
      const setting = entry.rules?.[RULE];
      return Array.isArray(setting) ? [[entry.files![0], setting[1].allow.join(', ')]] : [];
    });
    expect(Object.fromEntries(own)).toMatchSnapshot();
  });
});
